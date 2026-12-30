"""Use two locally built --test installers only. No live desktop or registry."""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def package(folder):
    exe = folder / "Starveil-TestOnly.exe"
    assert digest(exe) == Path(str(exe) + ".sha256").read_text().split()[0]
    return exe, json.loads(Path(str(exe) + ".files.json").read_bytes())


def test(old, dist, faults):
    prior, before = package(old)
    current, expected = package(dist)
    with tempfile.TemporaryDirectory(dir=dist, prefix="升级 test ") as tmp:
        root = Path(tmp)
        (root / "fixture.flag").write_text("Starveil installer test", "ascii")
        home = root / "Programs/Codex-Starveil"
        desk = root / "Desktop"
        menu = root / "Menu/Codex 星幕"
        link = menu / "检查星幕更新.lnk"
        desktop = desk / "Codex 星幕.lnk"
        env = {k: os.environ[k] for k in ("SystemRoot", "WINDIR", "COMSPEC", "PATHEXT")}
        env.update(PATH=str(Path(env["SystemRoot"]) / "System32"), TMP=tmp, TEMP=tmp,
                   APPDATA=tmp, LOCALAPPDATA=tmp, USERPROFILE=tmp, STARVEIL_FIXTURE=tmp)

        def run(command, rc=0):
            job = subprocess.run(command, cwd=tmp, env=env, timeout=90, creationflags=subprocess.CREATE_NO_WINDOW)
            if job.returncode != rc:
                if (home.parent / "error.txt").exists():
                    print((home.parent / "error.txt").read_text("utf8"))
                raise AssertionError((command[0], job.returncode, rc))

        def snapshot():
            return {str(p.relative_to(home)): digest(p) for p in home.rglob("*") if p.is_file()}

        run([prior, "/S", "/TESTONLY"])
        assert all(digest(home / n) == h for n, h in before.items())
        extra = home / "我的壁纸.jpg"
        extra.write_bytes(b"user content")
        old_link = digest(desktop)
        args = [current, "/S", "/TESTONLY"]
        initial = snapshot()
        # Only pre-updater releases need to create a link. Existing links belong to the user.
        had_updater = "update.pyw" in before
        assert link.exists() == had_updater
        old_update_link = link.read_bytes() if had_updater else None
        if faults:
            sky = home / "sky.js"
            original = sky.read_bytes()
            sky.write_bytes(b"manual edit")
            run(args, 3)
            assert sky.read_bytes() == b"manual edit"
            sky.write_bytes(original)
            with (home / "runtime/python314.dll").open("rb"):
                run(args, 4)
            if not had_updater:
                link.write_bytes(b"another link")
                run(args, 3)
                assert link.read_bytes() == b"another link"
                link.unlink()
            # Windows denies replacement of an open file. Earlier writes must roll back.
            with (home / "Uninstall.exe").open("rb"):
                run(args, 2)
            assert snapshot() == initial and link.exists() == had_updater
            if had_updater:
                assert link.read_bytes() == old_update_link
            print("PASS edits, busy runtime, link protection and partial update rollback")
        run(args)
        assert all(digest(home / n) == h for n, h in expected.items())
        if had_updater:
            assert link.read_bytes() == old_update_link
        assert digest(desktop) == old_link and extra.read_bytes() == b"user content"
        assert ('-I -B -X utf8 "' + str(home / 'update.pyw') + '"').encode('utf-16-le') in link.read_bytes()
        run([home / "runtime/pythonw.exe", "-I", "-B", "-X", "utf8", home / "launch.pyw", "--self-test"])
        installed = snapshot()
        run(args)
        run([prior, "/S", "/TESTONLY"], 3)
        assert snapshot() == installed
        run([home / "Uninstall.exe", "/S"])
        for _ in range(200):
            if not (home / "Uninstall.exe").exists():
                break
            time.sleep(.1)
        time.sleep(.5)
        assert list(home.iterdir()) == [extra] and not menu.exists() and not desktop.exists()
        print("PASS direct upgrade, shortcut retention, update link, self-test, downgrade guard and uninstall", old.name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--old", type=Path, required=True)
    parser.add_argument("--dist", type=Path, required=True)
    parser.add_argument("--faults", action="store_true")
    args = parser.parse_args()
    test(args.old.resolve(), args.dist.resolve(), args.faults)
