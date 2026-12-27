"""Starveil launcher for the Windows Store edition of Codex. Python 3.10+."""

import base64
import ctypes
from dataclasses import dataclass
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import time
from urllib.parse import urlsplit

try:
    import psutil
    import websocket
except ImportError:
    sys.exit("请先用当前 Python 安装依赖。python -m pip install -r requirements.txt")

if not callable(getattr(websocket, "create_connection", None)) or not hasattr(websocket, "WebSocketException"):
    sys.exit("需要 websocket-client。请在独立虚拟环境中按 requirements.txt 安装依赖。")

ROOT = Path(__file__).resolve().parent
FAMILY = "OpenAI.Codex_2p2nqsd0c76g0"
LOOPBACK = "127.0.0.1"
PROBE = """location.protocol === 'app:' && location.host === '-' &&
location.pathname === '/index.html' && window === top &&
!!document.querySelector('main[data-app-shell-main-surface], main.main-surface') &&
!!document.querySelector('#app-shell-sidebar, [data-app-shell-frame], aside.app-shell-left-panel, [data-codex-composer-root]')"""


def package_paths():
    """Ask Windows for registered packages of this exact family. No PATH lookup."""
    kernel = ctypes.WinDLL("kernel32")
    uint = ctypes.c_uint32
    string = ctypes.c_wchar_p
    ptr = ctypes.POINTER
    ref = ctypes.byref
    packages = kernel.GetPackagesByPackageFamily
    packages.argtypes = [string, ptr(uint), ptr(string), ptr(uint), ptr(ctypes.c_wchar)]
    path_of = kernel.GetPackagePathByFullName
    path_of.argtypes = [string, ptr(uint), ptr(ctypes.c_wchar)]
    count, size = uint(), uint()
    insufficient_buffer = 122
    status = packages(FAMILY, ref(count), None, ref(size), None)
    if status == 0 and not count.value:
        return
    if status != insufficient_buffer:
        raise ctypes.WinError(status)
    names = (string * count.value)()
    buf = ctypes.create_unicode_buffer(size.value)
    status = packages(FAMILY, ref(count), names, ref(size), buf)
    if status:
        raise ctypes.WinError(status)
    for name in names[:count.value]:
        length = uint()
        if path_of(name, ref(length), None) != insufficient_buffer:
            continue
        path = ctypes.create_unicode_buffer(length.value)
        if path_of(name, ref(length), path) == 0:
            yield Path(path.value)


def installation():
    if sys.platform != "win32":
        raise RuntimeError("桌面启动器仅支持 Windows。其他系统可使用离线预览。")
    matches = set()
    for folder in package_paths():
        exe = folder / "app" / "ChatGPT.exe"
        if (folder.is_absolute() and exe.is_file() and not exe.is_symlink()
                and (exe.parent / "resources" / "app.asar").is_file()):
            matches.add(exe)
    if len(matches) != 1:
        raise RuntimeError("未能唯一定位受支持的 Microsoft Store 版 Codex。")
    if os.environ.get("CODEX_ELECTRON_USER_DATA_PATH", "").strip():
        raise RuntimeError("检测到自定义客户端数据目录。请用标准环境启动。")
    roaming = Path(os.environ.get("APPDATA", ""))
    if not roaming.is_absolute():
        raise RuntimeError("无法定位 Windows 漫游数据目录。")
    # Owl locks its Chromium profile before the Electron bootstrap runs.
    return matches.pop(), "--user-data-dir=" + str(roaming / "Codex" / "web" / "Codex")


def require_closed(exe):
    for proc in psutil.process_iter(["name"]):
        if (proc.info["name"] or "").casefold() != exe.name.casefold():
            continue
        try:
            path = Path(proc.exe())
        except psutil.NoSuchProcess:
            continue
        except psutil.AccessDenied:
            raise RuntimeError("无法确认桌面进程状态。请完全退出 Codex 后重试。") from None
        package = path.parent.parent.name.casefold()
        if path == exe or (package.startswith("openai.codex_") and package.endswith("_2p2nqsd0c76g0")):
            raise RuntimeError("Codex 正在运行。请先从托盘完全退出，再运行星幕。")


def assets():
    result = []
    for name in ("sky.js", "default.jpg"):
        path = ROOT / name
        if path.is_symlink() or not path.is_file():
            raise ValueError(f"星幕资源缺失或不是普通文件 {name}")
        st = path.stat()
        result.append((st.st_mtime_ns, st.st_size, st.st_ino))
    return result


def bundle():
    before = assets()
    source = (ROOT / "sky.js").read_text("utf-8")
    image = (ROOT / "default.jpg").read_bytes()
    if not source.lstrip().startswith("async function starfield(") or not source.rstrip().endswith("}"):
        raise ValueError("sky.js 不完整。")
    if not image.startswith(b"\xff\xd8\xff") or not image.rstrip().endswith(b"\xff\xd9"):
        raise ValueError("default.jpg 必须是完整的 JPEG 图片。")
    if assets() != before:
        raise ValueError("正在写入星幕资源，请稍后重试。")
    data = base64.b64encode(image).decode("ascii")
    return '(' + source + ')("data:image/jpeg;base64,' + data + '", false)'


def digest(code):
    return hashlib.sha256(code.encode("utf-8")).hexdigest()


@dataclass
class Desktop:
    proc: psutil.Process
    created: float
    exe: Path
    profile: str
    port: int
    target: str = ""

    def owns_listener(self):
        proc = self.proc
        if (not proc.is_running() or proc.create_time() != self.created
                or Path(proc.exe()) != self.exe):
            raise RuntimeError("客户端进程已更换，停止加载。")
        flags = [self.profile, "--remote-debugging-address=" + LOOPBACK,
                 f"--remote-debugging-port={self.port}"]
        args = proc.cmdline()
        if any(flag not in args for flag in flags):
            raise RuntimeError("客户端的启动参数不符。")
        listeners = [c for c in psutil.net_connections(kind="tcp")
                     if c.status == psutil.CONN_LISTEN and c.laddr.port == self.port]
        if not listeners:
            return False
        if (len(listeners) != 1 or listeners[0].pid != proc.pid
                or listeners[0].laddr.ip != LOOPBACK):
            raise RuntimeError("无法确认调试端口只属于本次启动的本机窗口。")
        return True


def launch(exe, profile):
    require_closed(exe)
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as reserve:
        reserve.bind((LOOPBACK, 0))
        port = reserve.getsockname()[1]
    started = time.time()
    child = subprocess.Popen(
        [str(exe), profile, "--remote-debugging-address=" + LOOPBACK,
         f"--remote-debugging-port={port}"],
        cwd=exe.parent, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    proc = psutil.Process(child.pid)
    created = proc.create_time()
    if created < started - 1 or Path(proc.exe()) != exe:
        raise RuntimeError("没有找到与本次启动匹配的新进程。")
    return Desktop(proc, created, exe, profile, port)


def targets(app):
    conn = http.client.HTTPConnection(LOOPBACK, app.port, timeout=2)
    try:
        conn.connect()
        if not app.owns_listener():
            return []
        conn.request("GET", "/json/list")
        response = conn.getresponse()
        if response.status != 200:
            return []
        return json.loads(response.read(2_000_000))
    finally:
        conn.close()


def address(target, port):
    url = urlsplit(target.get("url", ""))
    tid = target.get("id", "")
    if (target.get("type") != "page" or url.scheme != "app" or url.netloc != "-"
            or url.path != "/index.html" or "overlay" in url.geturl().lower()
            or not re.fullmatch("[a-fA-F0-9]{32}", tid)):
        return None
    path = f"/devtools/page/{tid}"
    allowed = [f"ws://{host}:{port}{path}" for host in (LOOPBACK, "localhost")]
    if target.get("webSocketDebuggerUrl") in allowed:
        return allowed[0]
    return None


def evaluate(ws, number, expression):
    ws.send(json.dumps({"id": number, "method": "Runtime.evaluate", "params": {
        "expression": expression, "returnByValue": True, "awaitPromise": True,
    }}))
    while True:
        msg = json.loads(ws.recv())
        if msg.get("id") == number:
            if "error" in msg or "exceptionDetails" in msg["result"]:
                return False
            return msg["result"]["result"].get("value") is True


def apply(app, code):
    deadline = time.monotonic() + (5 if app.target else 45)
    while time.monotonic() < deadline:
        time.sleep(0.65)
        if not app.owns_listener():
            continue
        try:
            for target in targets(app):
                if app.target and target.get("id") != app.target:
                    continue
                url = address(target, app.port)
                if not url or not app.owns_listener():
                    continue
                with socket.create_connection((LOOPBACK, app.port), timeout=5) as sock:
                    if not app.owns_listener():
                        return False
                    ws = websocket.create_connection(
                        url, socket=sock, timeout=8, suppress_origin=True, redirect_limit=0,
                    )
                    try:
                        if not evaluate(ws, 1, PROBE):
                            continue
                        if not evaluate(ws, 2, code):
                            return False
                        app.target = target["id"]
                        return True
                    finally:
                        ws.close()
        except (OSError, websocket.WebSocketException, http.client.HTTPException):
            continue
    return False


def watch(app, loaded):
    """One watcher for this PID. No idle debugger connection or file writes."""
    pending = done = None
    while True:
        try:
            app.proc.wait(timeout=0.48)
            return
        except psutil.TimeoutExpired:
            pass
        try:
            if (ROOT / "hot.off").exists():
                pending = None
                continue
            sig = assets()
            if sig == done:
                continue
            if pending != sig:
                pending = sig
                continue
            source = bundle()
        except (OSError, ValueError):
            pending = None
            continue
        version = digest(source)
        if version != loaded and apply(app, source):
            loaded = version
        done = sig


def run():
    code = bundle()
    app = launch(*installation())
    if not apply(app, code):
        raise RuntimeError("未加载星幕。请确认已登录且当前版本支持桌面主页面。")
    print("STARVEIL_READY", flush=True)
    watch(app, digest(code))


def main(args):
    if args == ["--check"]:
        bundle()
        installation()
        print("本地资源和 Windows 安装路径检查通过，未启动客户端。")
        return 0
    if args == ["--run"]:
        run()
        return 0
    if args:
        raise RuntimeError("用法：start.cmd [--check]")
    if sys.platform != "win32":
        raise RuntimeError("桌面启动器仅支持 Windows。")
    # The worker launches its own client. It cannot be told to attach to an existing PID.
    worker = subprocess.Popen(
        [sys.executable, "-I", "-B", "-X", "utf8", str(ROOT / "start.py"), "--run"],
        cwd=ROOT, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        creationflags=subprocess.CREATE_NO_WINDOW, encoding="utf-8", errors="replace",
    )
    with worker.stdout as output:
        line = output.readline().strip()
    if line != "STARVEIL_READY":
        print(line or "星幕启动失败。")
        print("若客户端已打开，请完全退出以关闭本地调试端口。")
        return 1
    print("星幕已启用。按 Ctrl + Alt + B 调节。")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except (RuntimeError, ValueError) as exc:
        print(str(exc), flush=True)
        sys.exit(1)
    except (OSError, psutil.Error, subprocess.SubprocessError) as exc:
        print("无法启动或连接新窗口。", type(exc).__name__, flush=True)
        sys.exit(1)
