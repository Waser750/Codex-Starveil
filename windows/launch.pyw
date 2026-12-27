"""Console-free Windows shortcut for the bundled Starveil runtime."""

import ctypes as ct
from ctypes import wintypes as w
from pathlib import Path
import sys
import time


def load():
    root = Path(__file__).resolve().parent
    if root.name == "windows" and not (root / "start.py").exists() and (root.parent / "build.py").is_file():
        root = root.parent  # Source checkout. The installer puts both files together.
    if not (root / "start.py").is_file():
        raise RuntimeError("找不到 start.py，请重新安装星幕。")
    if str(root) not in sys.path:
        sys.path.append(str(root))
    import start
    if start.ROOT != root:
        raise RuntimeError("启动器路径不匹配，请重新安装星幕。")
    return start


def restore(apps):
    """Only unowned Chromium main windows on the caller's desktop are eligible."""
    user = ct.WinDLL("user32")
    user.GetWindow.restype = w.HWND
    choices = []

    def pid_of(hwnd):
        pid = w.DWORD()
        user.GetWindowThreadProcessId(hwnd, ct.byref(pid))
        return pid.value

    @ct.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)
    def visit(value, _):
        hwnd = w.HWND(value)
        proc = apps.get(pid_of(hwnd))
        if not proc or user.GetWindow(hwnd, 4) or user.GetWindowLongW(hwnd, -20) & 0x08000080:
            return True  # GW_OWNER, WS_EX_NOACTIVATE or WS_EX_TOOLWINDOW
        name, rect = ct.create_unicode_buffer(80), w.RECT()
        user.GetClassNameW(hwnd, name, len(name))
        if name.value == "Chrome_WidgetWin_1" and user.GetWindowRect(hwnd, ct.byref(rect)):
            width, height = rect.right - rect.left, rect.bottom - rect.top
            if user.IsIconic(hwnd) or (width >= 300 and height >= 200):
                resizable = bool(user.GetWindowLongW(hwnd, -16) & 0x40000)
                rank = (bool(user.IsWindowVisible(hwnd)), resizable, width * height)
                choices.append((rank, hwnd, proc))
        return True

    user.EnumWindows(visit, 0)
    if not choices:
        return False
    _, hwnd, proc = max(choices, key=lambda item: item[0])
    if not proc.is_running() or pid_of(hwnd) != proc.pid:
        return False
    if user.IsIconic(hwnd):
        user.ShowWindowAsync(hwnd, 9)  # SW_RESTORE
    elif not user.IsWindowVisible(hwnd):
        user.ShowWindowAsync(hwnd, 5)  # SW_SHOW retains maximization
    for _ in range(20):
        if pid_of(hwnd) != proc.pid or not proc.is_running():
            return False
        if user.IsWindowVisible(hwnd) and not user.IsIconic(hwnd):
            user.SetForegroundWindow(hwnd)  # Windows may flash the taskbar instead.
            return True
        time.sleep(.04)
    return False


def launch(api):
    kernel = ct.WinDLL("kernel32", use_last_error=True)
    kernel.CreateMutexW.argtypes = [w.LPVOID, w.BOOL, w.LPCWSTR]
    kernel.CreateMutexW.restype = w.HANDLE
    ct.set_last_error(0)
    lock = kernel.CreateMutexW(None, False, r"Local\CodexStarveil.Launch")
    status = ct.get_last_error()
    if not lock:
        raise ct.WinError(status)
    try:
        if status == 183:  # Another click is already starting the app.
            return
        exe, profile = api.installation()
        running, apps = False, {}
        for proc in api.psutil.process_iter(["name"]):
            if (proc.info["name"] or "").casefold() != exe.name.casefold():
                continue
            try:
                if Path(proc.exe()) != exe:
                    continue
                running = True
                args = proc.cmdline()
                if args and not any(arg == "--type" or arg.startswith("--type=") for arg in args):
                    apps[proc.pid] = proc
            except api.psutil.NoSuchProcess:
                continue
        if running:
            if not apps or not restore(apps):
                raise RuntimeError("Codex 已运行，未找到可恢复的主窗口。请查看系统托盘。")
            return
        code = api.bundle()
        app = api.launch(exe, profile)  # Rechecks all running instances before spawning.
        if not api.apply(app, code):
            raise RuntimeError("未能加载星幕。请确认已登录且当前版本支持桌面主页面。")
    finally:
        kernel.CloseHandle(w.HANDLE(lock))
    # Release the click guard before the original PID-bound watcher goes to sleep.
    try:
        api.watch(app, api.digest(code))
    except api.psutil.NoSuchProcess:
        pass


def main(args):
    if args not in ([], ["--check"], ["--self-test"]):
        return 2
    try:
        api = load()
        if args:
            api.bundle()
            if args == ["--check"]:
                api.installation()
        else:
            launch(api)
        return 0
    except (Exception, SystemExit) as exc:
        if not args and hasattr(ct, "WinDLL"):
            message = str(exc) if isinstance(exc, (RuntimeError, ValueError)) else "星幕启动失败，请检查安装是否完整。"
            message += "\n若客户端已打开，请从托盘完全退出以关闭本机调试端口，再重试。"
            ct.WinDLL("user32").MessageBoxW(None, message, "Codex · 星幕 V2", 0x10)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
