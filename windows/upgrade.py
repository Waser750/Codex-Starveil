"""Run from the installer's private staging directory, never the old installation."""
import ctypes
import hashlib
import json
import os
from pathlib import Path
import stat
import sys
import tempfile
import winreg

# SHA-256 of json.dumps(release_file_hashes, sort_keys=True). The four 2.2
# packages share a file list. 2.3 adds update.pyw. Keep historical sets explicit.
BASES = {
    "2.5.0": "a8bf0b19d1462d58c738a4441a56c3e130e5de6c726763a97421e2f5c423db27",
    "2.4.0": "517adeae9c2758e7eb277f82d9afd1a554fffb65ec908e426f08896814403b4d",
    "2.3.3": "a3ac16bd4029c071620c8775cd8e23cbfadcd9c891f5f8464110f138b8a53c92",
    "2.3.2": "20b5d85cf1ee4974a2c37963cda20efe4b67fda00fe4bef35861797ab2db19f9",
    "2.3.1": "7f6f257b5e3976777769bb7642b3a40b827a1c710ca2facb38591279e58c8ce9",
    "2.3.0": "dae2d11c3145c42df4c717b7b3fcd54fd7540940e4b9fedcfceb60983f23101b",
    "2.2.0": "f9019ca428b3cd153f5702f5731b2f6d2a5370a65fa9ab50c282ee0e6a3330e4",
    "2.2.1": "0ba51f8a93e2d96d4c5d59284ecb212d8cad330e6af4d9675546958abb20a079",
    "2.2.2": "b5a9552659080f33ebf990e10b07d3ca21ba3474ea7cf6af7940bb9d5f904c44",
    "2.2.3": "0ed0a850f9a48218e21352181a8c2618d1abd7b3d549fecc3dce88f82ea8efe6",
}
ARP = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Waser750.Codex-Starveil"
STAGE = Path(__file__).resolve().parent
LINK = "检查星幕更新.lnk"


def require(condition):
    if not condition:
        raise ValueError("installation mismatch")


def check_path(path):
    require(path.resolve() == path)
    if os.path.lexists(path):
        require(not path.lstat().st_file_attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT)


def digest(path):
    check_path(path)
    require(path.is_file() and path.stat().st_size < 128 * 1024 * 1024)
    return hashlib.sha256(path.read_bytes()).hexdigest()


def owner(root):
    buf = ctypes.create_unicode_buffer(256)
    ctypes.windll.kernel32.GetPrivateProfileStringW("Install", "Owner", "", buf, len(buf),
                                                   str(root / "Starveil.ini"))
    return buf.value


def replace(path, data, fresh=False):
    check_path(path)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as out:
        temp = Path(out.name)
        try:
            out.write(data)
            out.flush()
            os.fsync(out.fileno())
        except Exception:
            out.close()
            temp.unlink()
            raise
    try:
        if fresh:
            temp.rename(path)  # Windows never replaces a conflicting file on rename.
        else:
            temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)


def upgrade(home, group, version, size, test):
    check_path(home)
    check_path(group)
    require(home.name == "Codex-Starveil" and group.name == "Codex 星幕")
    for name in ("Starveil.ini", "Uninstall.exe"):
        digest(home / name)
    previous = owner(home)
    old = previous.removeprefix("Waser750.Codex-Starveil.").removesuffix(".x64")
    require(previous == f"Waser750.Codex-Starveil.{old}.x64" and old in BASES)
    require(tuple(map(int, old.split("."))) < tuple(map(int, version.split("."))))
    require(owner(STAGE) == f"Waser750.Codex-Starveil.{version}.x64")
    target = json.loads((STAGE / "files.json").read_bytes())
    for name, expected in target.items():
        require((home / name).resolve().is_relative_to(home))
        require(digest(STAGE / name) == expected)
    source = {name: digest(home / name) for name in target
              if not (old.startswith("2.2.") and name == "update.pyw")}
    require(hashlib.sha256(json.dumps(source, sort_keys=True).encode()).hexdigest() == BASES[old])
    new_link = group / LINK
    changes = [(home / name, STAGE / name, name not in source)
               for name in target if source.get(name) != target[name]]
    if old.startswith("2.2."):
        changes.append((new_link, STAGE / LINK, True))
    changes += [(home / name, STAGE / name, False) for name in ("Uninstall.exe", "Starveil.ini")]
    for dest, _, fresh in changes:
        check_path(dest)
        if fresh:
            require(not os.path.lexists(dest))
    backup = {dest: None if fresh else dest.read_bytes() for dest, _, fresh in changes}
    key = None
    if not test:
        key = winreg.OpenKey(winreg.HKEY_CURRENT_USER, ARP, 0,
                             winreg.KEY_READ | winreg.KEY_SET_VALUE | winreg.KEY_WOW64_64KEY)
        require(winreg.QueryValueEx(key, "InstallLocation")[0] == str(home))
        require(winreg.QueryValueEx(key, "UninstallString")[0] == f'"{home / "Uninstall.exe"}"')
        require(winreg.QueryValueEx(key, "DisplayVersion")[0] == old)
        old_size = winreg.QueryValueEx(key, "EstimatedSize")[0]
    done = []
    try:
        for dest, src, fresh in changes:
            if not fresh:
                require(dest.read_bytes() == backup[dest])
            replace(dest, src.read_bytes(), fresh)
            done.append(dest)
            require(digest(dest) == digest(src))
        require(all(digest(home / name) == expected for name, expected in target.items()))
        require(owner(home) == owner(STAGE))
        if key:
            winreg.SetValueEx(key, "EstimatedSize", 0, winreg.REG_DWORD, int(size))
            winreg.SetValueEx(key, "DisplayVersion", 0, winreg.REG_SZ, version)
        return 0
    except Exception:
        failed = False
        for dest in reversed(done):
            try:
                if backup[dest] is None:
                    dest.unlink()
                else:
                    replace(dest, backup[dest])
            except OSError:
                failed = True
        if key:
            try:
                winreg.SetValueEx(key, "EstimatedSize", 0, winreg.REG_DWORD, old_size)
            except OSError:
                failed = True
        return 9 if failed else 2
    finally:
        if key:
            key.Close()


if __name__ == "__main__":
    try:
        sys.exit(upgrade(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3], sys.argv[4], sys.argv[5] == "fixture"))
    except Exception:
        if sys.argv[-1] == "fixture":
            import traceback
            Path(sys.argv[1]).parent.joinpath("error.txt").write_text(traceback.format_exc(),"utf8")
        sys.exit(3)
