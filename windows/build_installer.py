"""Build the Windows installer with a clean, explicit allowlist and NSIS 3.13."""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import runtime


def lines(blob):
    return blob.decode("utf-8-sig").replace("\r\r\n", "\n").replace("\r\n", "\n").replace("\r", "\n")


def payload(cache, offline):
    files = {"runtime/" + name: b for name, b in runtime.assemble(cache, offline).items()}
    for name in ("LICENSE", "default.jpg", "sky.js", "start.py", "windows/launch.pyw",
                 "windows/starveil.ico", "windows/update.pyw"):
        p = ROOT / name
        if not p.is_file() or p.resolve() != p:
            raise ValueError(f"missing or redirected input {p}")
        b = p.read_bytes()
        if p.suffix in (".py", ".pyw", ".js", ""):
            b = lines(b).encode("utf-8")
        files[p.name] = b

    terms = [(HERE / "terms.txt").read_text("utf-8"), lines(files["LICENSE"])]
    for name in ["THIRD_PARTY.txt", *(item.license for item in runtime.LOCK)]:
        terms.append(lines(files["runtime/" + name]))
    files["Licenses.txt"] = "\n\n".join(terms).replace("\n", "\r\n").encode("utf-16")
    return files


def directives(files):
    """Generate static commands for extraction and itemized removal. No recursive deletes."""
    folders = {p for name in files for p in Path(name).parents if p != Path(".")}
    depths = sorted(folders, key=lambda p: (len(p.parts), str(p)))
    out = ["!macro CheckPaths"]
    for folder in depths:
        out.append(f'  !insertmacro RejectLink "$INSTDIR\\{folder}"')
    out.extend(["!macroend", "!macro ExtractPayload"])
    for folder in [Path("."), *depths]:
        parent = "" if folder == Path(".") else "\\" + str(folder)
        out.append(f'  SetOutPath "$INSTDIR{parent}"')
        out.append('  IfErrors failed')
        for name in sorted(files):
            if Path(name).parent == folder:
                out.append(f'  File "payload\\{Path(name)}"')
                out.append('  IfErrors failed')
    out.extend(["!macroend", "!macro RemovePayload"])
    for name in sorted(files):
        out.append(f'  Delete "$INSTDIR\\{Path(name)}"')
    for folder in reversed(depths):
        out.append(f'  RMDir "$INSTDIR\\{folder}"')
    out.append("!macroend\n")
    return "\n".join(out)


def compile_setup(nsis, dest, cache, offline, test):
    if os.name != "nt":
        raise SystemExit("Build this installer on Windows x64.")
    version = json.loads((ROOT / "package.json").read_bytes())["version"]
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        raise ValueError("expected a numeric release version")
    compiler = Path(nsis).resolve()
    v = subprocess.check_output([compiler, "/VERSION"]).decode().strip()
    if not v.startswith("v3.13"):
        raise ValueError("use NSIS 3.13 Unicode")
    subprocess.run([sys.executable, "-I", "-B", str(ROOT / "build.py"), "--check"], check=True)
    files = payload(cache.resolve(), offline)
    dest.mkdir(parents=True, exist_ok=True)
    name = "Starveil-TestOnly.exe" if test else "Codex-Starveil-Setup-x64.exe"
    with tempfile.TemporaryDirectory(prefix="starveil-", dir=dest) as tmp:
        work = Path(tmp)
        for key, blob in files.items():
            target = work / "payload" / key
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(blob)
        (work / "files.json").write_text(json.dumps({k: sha256(b).hexdigest() for k, b in files.items()}), "ascii")
        for src in ("installer.nsi", "links.nsh", "upgrade.py"):
            shutil.copyfile(HERE / src, work / src)
        (work / "files.nsh").write_text(directives(files), encoding="utf-8-sig")
        commands = [compiler, "/NOCONFIG", "/INPUTCHARSET", "UTF8", "/V2", "/WX",
                    "/DSV_VERSION=" + version, "/DSV_SIZE=" + str(sum(map(len, files.values())) // 1024)]
        if test:
            commands.append("/DSTARVEIL_TEST")
        subprocess.run([*commands, "installer.nsi"], check=True, cwd=work)
        artifact = work / name
        digest = sha256(artifact.read_bytes()).hexdigest()
        artifact.replace(dest / name)
    print(name, digest)
    (dest / (name + ".sha256")).write_text(f"{digest}  {name}\n", encoding="ascii", newline="\n")
    records = {k: sha256(b).hexdigest() for k, b in sorted(files.items())}
    (dest / (name + ".files.json")).write_text(json.dumps(records, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--makensis", default="makensis.exe", help="NSIS Bin/makensis.exe")
    parser.add_argument("--dest", type=Path, required=True, help="dedicated build output folder")
    parser.add_argument("--cache", type=Path, required=True, help="verified archive cache")
    parser.add_argument("--offline", action="store_true")
    parser.add_argument("--test", action="store_true", help="build an isolated test fixture instead")
    args = parser.parse_args()
    compile_setup(shutil.which(args.makensis) or args.makensis, args.dest.resolve(),
                  args.cache, args.offline, args.test)
