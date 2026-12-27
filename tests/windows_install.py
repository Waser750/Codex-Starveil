"""Run the dedicated NSIS fixture on Windows, with no system Python on PATH.

Usage: python -I -B tests/windows_install.py --dist ../windows-release/dist
Pass only the output directory of a trusted build_installer.py --test build.
"""
from pathlib import Path
import argparse
from hashlib import sha256
import json
import os
import subprocess
import tempfile
import time


def require(ok, detail):
    if not ok:
        raise AssertionError(detail)


def hash_file(path):
    return sha256(path.read_bytes()).hexdigest()


def test(dist):
    exe = dist / "Starveil-TestOnly.exe"
    require(exe.is_file() and not exe.is_symlink(), "build the independent --test package first")
    require(hash_file(exe) == Path(str(exe) + ".sha256").read_text().split()[0], "fixture hash")
    expected = json.loads(Path(str(exe) + ".files.json").read_bytes())
    release = dist / "Codex-Starveil-Setup-x64.exe.files.json"
    if release.exists():
        require(expected == json.loads(release.read_bytes()), "release payload differs")
    with tempfile.TemporaryDirectory(dir=dist, prefix="测试 Starveil ") as tmp:
        base = Path(tmp)
        (base / "fixture.flag").write_text("Starveil installer test", "ascii")
        home, desktop, menu = base / "Programs/Codex-Starveil", base / "Desktop", base / "Menu/Codex 星幕"
        desktop.mkdir()
        official = desktop / "Codex.lnk"
        official.write_bytes(b"preserve official")
        link = desktop / "Codex 星幕.lnk"
        remove = menu / "卸载星幕，恢复原版.lnk"
        system = Path(os.environ["SystemRoot"]) / "System32"
        env = {k: os.environ[k] for k in (
            "SystemRoot", "WINDIR", "TEMP", "TMP", "USERPROFILE", "APPDATA", "LOCALAPPDATA",
            "PROGRAMDATA", "COMSPEC", "PATHEXT") if k in os.environ}
        env.update(STARVEIL_FIXTURE=tmp, PATH=str(system), PYTHONHOME="missing", PYTHONPATH="missing")

        def run(args, code=0):
            p = subprocess.run(args, cwd=tmp, env=env, timeout=50, creationflags=subprocess.CREATE_NO_WINDOW)
            require(p.returncode == code, f"{Path(args[0]).name} returned {p.returncode}, expected {code}")
        def install(code=0):
            run([exe, "/S", "/TESTONLY"], code)
        def uninstall():
            # NSIS relaunches the uninstaller in TEMP, so the first process can exit early.
            run([home / "Uninstall.exe", "/S"])
            for _ in range(240):
                if not (home / "Uninstall.exe").exists():
                    break
                time.sleep(0.1)
            time.sleep(0.35)
            require(not (home / "Uninstall.exe").exists(), "uninstaller still present")

        run([exe, "/S"], 7)
        require(not home.exists(), "fixture installed without its explicit flag")
        link.write_bytes(b"unrelated")
        install(3)
        require(not home.exists() and link.read_bytes() == b"unrelated", "shortcut collision")
        link.unlink()
        print("PASS silent mode guard and existing desktop entry")
        install()
        for name, digest in expected.items():
            require(hash_file(home / name) == digest, name)
        print("PASS installed payload", len(expected), "verified files")
        py = home / "runtime/pythonw.exe"
        script = home / "launch.pyw"
        run([py, "-I", "-B", "-X", "utf8", script, "--self-test"])
        for item in (link, menu / "Codex 星幕.lnk", remove):
            require(item.is_file(), item.name)
            raw = item.read_bytes()
            require(raw[:4] == b"L\0\0\0", "invalid Shell Link")
            if item != remove:
                require(('-I -B -X utf8 "' + str(script) + '"').encode("utf-16-le") in raw, "entry arguments")
                require("pythonw.exe".encode("utf-16-le") in raw or b"pythonw.exe" in raw, "runtime")
        prior = hash_file(link)
        install()
        require(prior == hash_file(link), "non-idempotent install")
        print("PASS Unicode paths, launch arguments, GUI self-test without Python and second install")
        uninstall()
        require(not link.exists() and not menu.exists() and not home.exists(), "incomplete uninstall")
        require(official.read_bytes() == b"preserve official", "official shortcut changed")
        print("PASS removal of owned shortcuts and complete clean uninstall")

        install()
        keep = home / "notes.txt"
        keep.write_bytes(b"user content")
        link.write_bytes(b"user changed link")
        uninstall()
        require(link.read_bytes() == b"user changed link" and keep.read_bytes() == b"user content",
                "unrelated files must remain")
        require(not menu.exists() and not py.exists(), "uninstall with foreign files")
        install(3)
        require(keep.read_bytes() == b"user content", "non-empty installation path overwritten")
        print("PASS changed shortcut and user files preserved, existing directory protected")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dist", type=Path, required=True)
    test(parser.parse_args().dist.resolve())
