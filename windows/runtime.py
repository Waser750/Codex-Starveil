"""Assemble an isolated CPython runtime for Windows x64 using only the stdlib.

Run from the repository root with Python 3.10+:
    python -I -B windows/runtime.py --output ../windows-release/runtime --cache ../windows-release/cache
Add --offline to require a previously populated cache. No pip or local site-packages are used.
"""
from __future__ import annotations

import argparse
from dataclasses import dataclass
from hashlib import sha256
from io import BytesIO
import os
from pathlib import Path
import re
import stat
import sys
import urllib.request
from zipfile import ZipFile


@dataclass(frozen=True)
class Archive:
    component: str
    source: str
    url: str
    size: int
    sha256: str
    license: str
    license_sha256: str


# SHA-256 from the file row on python.org and the two PyPI release JSON records.
# The license digests bind each notice to the unmodified file inside its verified archive.
LOCK = (
    Archive(
        "CPython 3.14.11 Windows x64 (PSF License Version 2 and bundled notices)",
        "https://www.python.org/downloads/release/python-31411/",
        "https://www.python.org/ftp/python/3.14.11/python-3.14.11-embed-amd64.zip",
        12663205, "52b9775fe08eb7344068fb2ea161482cd78fdccbbe921603271cd60aaaec5964",
        "LICENSE.txt", "935cf13e19f8c31b497d20b05d73623431a226b230c3599bc30fa3348979bc68",
    ),
    Archive(
        "psutil 7.2.2 (BSD-3-Clause)",
        "https://pypi.org/pypi/psutil/7.2.2/json",
        "https://files.pythonhosted.org/packages/b4/90/e2159492b5426be0c1fef7acba807a03511f97c5f86b3caeda6ad92351a7/"
        "psutil-7.2.2-cp37-abi3-win_amd64.whl",
        137737, "eb7e81434c8d223ec4a219b5fc1c47d0417b12be7ea866e24fb5ad6e84b3d988",
        "psutil-7.2.2.dist-info/LICENSE", "c7adc4d5d1337a548b967421f1fbe258b93033a0417708fd6f4e38f8ecbceb80",
    ),
    Archive(
        "websocket-client 1.9.2 (Apache-2.0)",
        "https://pypi.org/pypi/websocket-client/1.9.2/json",
        "https://files.pythonhosted.org/packages/d5/d2/cc4dc1271e464942db7ee278baae2daa99ee77cb2af744025c04da585a3e/"
        "websocket_client-1.9.2-py3-none-any.whl",
        95786, "e1a673830a9c7bfa47b1cd3d5e4178f4c9651d80a4eab02c9c23a1c3ec6250ce",
        "websocket_client-1.9.2.dist-info/licenses/LICENSE",
        "14214b7bbb6952ada76afea206b6c393f2563d4e7678be0232e1a1d216716679",
    ),
)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise ValueError("unexpected redirect while downloading a pinned archive")


def regular(path: Path) -> Path:
    if path.is_symlink() or path.resolve() != path:
        raise ValueError(f"refusing redirected path: {path}")
    return path


def write_new(path: Path, data: bytes) -> None:
    regular(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("xb") as stream:
        stream.write(data)
    if path.read_bytes() != data:
        raise ValueError(f"write verification failed: {path}")


def fetch(item: Archive, cache: Path, offline: bool) -> bytes:
    path = regular(cache / item.url.rsplit("/", 1)[1])
    cached = path.exists()
    if cached:
        with path.open("rb") as stream:
            data = stream.read(item.size + 1)
    elif offline:
        raise FileNotFoundError(f"missing offline input: {path}")
    else:
        opener = urllib.request.build_opener(NoRedirect)
        with opener.open(item.url, timeout=90) as response:
            if response.status != 200 or response.url != item.url:
                raise ValueError(f"unexpected response for {path.name}")
            data = response.read(item.size + 1)
    if len(data) != item.size or sha256(data).hexdigest() != item.sha256:
        raise ValueError(f"archive size or SHA-256 mismatch: {path.name}")
    if not cached:
        write_new(path, data)
    print(f"{'cache' if cached else 'download'}  {path.name}  {item.sha256}")
    return data


def assemble(cache: Path, offline: bool) -> dict[str, bytes]:
    files = {}
    seen = set()
    notes = [
        "Starveil Windows x64 runtime",
        "",
        "The CPython embeddable distribution includes Microsoft Distributable Code.",
        "See LICENSE.txt for its Windows redistribution conditions and all Python notices.",
        "Starveil changed only python314._pth in this distribution to allow importing",
        "start.py from the application directory. The two wheels were unpacked intact.",
    ]
    for item in LOCK:
        with ZipFile(BytesIO(fetch(item, cache, offline))) as archive:
            for member in archive.infolist():
                key = member.filename
                if (key.casefold() in seen or stat.S_ISLNK(member.external_attr >> 16)
                        or any(not re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9_.-]*", part)
                               or part.endswith(".") for part in key.split("/"))):
                    raise ValueError(f"unexpected or duplicate archive member: {key!r}")
                seen.add(key.casefold())
                files[key] = archive.read(member)
        if sha256(files[item.license]).hexdigest() != item.license_sha256:
            raise ValueError(f"license text mismatch for {item.component}")
        notes.extend(("", item.component, f"License: {item.license}", f"Source: {item.source}",
                      f"Download: {item.url}", f"SHA-256: {item.sha256}"))
    required = {"python.exe", "pythonw.exe", "python314.dll", "python3.dll", "python314.zip",
                "python314._pth", "vcruntime140.dll", "vcruntime140_1.dll",
                "psutil/_psutil_windows.pyd", "websocket/__init__.py"}
    if required - files.keys():
        raise ValueError(f"missing components: {sorted(required - files.keys())}")
    # No 'import site', environment search, per-user packages, or current directory.
    files["python314._pth"] = b"python314.zip\r\n.\r\n..\r\n"
    files["THIRD_PARTY.txt"] = ("\r\n".join(notes) + "\r\n").encode("ascii")
    return files


def build(output: Path, cache: Path, offline: bool = False) -> None:
    output, cache = (regular(Path(os.path.abspath(p))) for p in (output, cache))
    if output.is_relative_to(cache) or cache.is_relative_to(output):
        raise ValueError("use separate non-nested output and cache directories")
    files = assemble(cache, offline)
    # Reuse a clean, matching output. Refuse extra files and never overwrite a user's edits.
    if output.exists():
        for path in output.rglob("*"):
            if regular(path).is_dir():
                continue
            key = path.relative_to(output).as_posix()
            if key not in files or not path.is_file() or path.read_bytes() != files[key]:
                raise ValueError(f"unexpected output file, use a fresh directory: {path}")
    for key, data in files.items():
        path = regular(output / key)
        if not path.exists():
            write_new(path, data)
        elif path.read_bytes() != data:
            raise ValueError(f"output file changed: {path}")
    print(f"{len(files)} files, {sum(map(len, files.values()))} bytes in {output}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", "--out", required=True, type=Path)
    parser.add_argument("--cache", required=True, type=Path)
    parser.add_argument("--offline", action="store_true", help="use only verified local archives")
    args = parser.parse_args()
    try:
        build(args.output, args.cache, args.offline)
    except (OSError, ValueError) as error:
        sys.exit(str(error))
