"""Manual check only. Use the public release API, with no local account or Codex data."""
import ctypes
import hashlib
import json
import os
from pathlib import Path
import re
import tempfile
import urllib.error
import urllib.request
from urllib.parse import urlsplit

REPO = "Waser750/Codex-Starveil"
API = "https://api.github.com/repos/" + REPO + "/releases/latest"
FILE = "Codex-Starveil-Setup-x64.exe"
VERSION = r"(?:0|[1-9]\d{0,5})(?:\.(?:0|[1-9]\d{0,5})){2}"


class ReleaseRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        u = urlsplit(newurl)
        if (req.full_url == API or u.scheme != "https" or
                u.netloc not in ("github.com", "release-assets.githubusercontent.com")):
            raise ValueError("Unexpected redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def get(url, limit):
    opener = urllib.request.build_opener(ReleaseRedirect)
    req = urllib.request.Request(url, headers={"User-Agent": "Codex-Starveil-Update"})
    with opener.open(req, timeout=45) as response:
        data = response.read(limit + 1)
        if response.status != 200 or not 0 < len(data) <= limit:
            raise ValueError("Invalid response")
        return data


def public_tag():
    prefix = f"https://github.com/{REPO}/releases/"
    req = urllib.request.Request(prefix + "latest", method="HEAD")
    with urllib.request.build_opener(ReleaseRedirect).open(req, timeout=25) as response:
        final = response.geturl()
        if not final.startswith(prefix + "tag/"):
            raise ValueError("Unexpected release page")
        return final.removeprefix(prefix + "tag/")


def check(installed):
    try:
        data = json.loads(get(API, 1024 * 1024))
    except urllib.error.HTTPError as error:
        if error.code not in (403, 429):
            raise
        error.close()
        # Shared networks can exhaust anonymous API quotas. Pin the web release
        # tag first so checksum and installer cannot straddle two releases.
        data = dict(tag_name=public_tag(), draft=False, prerelease=False, assets=None)
    tag = data["tag_name"]
    if (data["draft"] or data["prerelease"] or not re.fullmatch("v" + VERSION, tag, re.ASCII)
            or not re.fullmatch(VERSION, installed, re.ASCII)):
        raise ValueError("Invalid version")
    if tuple(map(int, tag[1:].split("."))) <= tuple(map(int, installed.split("."))):
        return None
    url = f"https://github.com/{REPO}/releases/download/{tag}/{FILE}"
    if data["assets"] is None:
        checksum = get(url + ".sha256", 256).decode("ascii").rstrip("\r\n")
        if not re.fullmatch("[0-9a-f]{64}  " + re.escape(FILE), checksum):
            raise ValueError("Invalid checksum")
        return url, None, checksum[:64]
    asset, = [a for a in data["assets"] if a["name"] == FILE]
    if (asset["browser_download_url"] != url or asset["state"] != "uploaded"
            or not 0 < asset["size"] <= 128 * 1024 * 1024
            or not re.fullmatch("sha256:[0-9a-f]{64}", asset["digest"])):
        raise ValueError("Invalid release asset")
    return url, asset["size"], asset["digest"][7:]


def download(url, size, digest):
    data = get(url, size or 128 * 1024 * 1024)
    if ((size is not None and len(data) != size) or hashlib.sha256(data).hexdigest() != digest
            or not data.startswith(b"MZ")):
        raise ValueError("Invalid download")
    path = Path(tempfile.mkdtemp(prefix="Starveil-update-")) / FILE
    try:
        with path.open("xb") as out:
            out.write(data)
        with open(str(path) + ":Zone.Identifier", "w", encoding="ascii") as zone:
            zone.write("[ZoneTransfer]\nZoneId=3\nHostUrl=" + url + "\n")
        if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            raise ValueError("Invalid file")
        return path
    except Exception:
        path.unlink(missing_ok=True)
        path.parent.rmdir()
        raise


def main():
    user = ctypes.windll.user32
    title = "Codex 星幕 · 检查更新"
    try:
        buf = ctypes.create_unicode_buffer(256)
        ctypes.windll.kernel32.GetPrivateProfileStringW("Install", "Owner", "", buf, len(buf),
                                                       str(Path(__file__).with_name("Starveil.ini")))
        current = re.fullmatch(r"Waser750\.Codex-Starveil\.(" + VERSION + r")\.x64", buf.value)
        asset = check(current[1])
        if not asset:
            user.MessageBoxW(None, "当前已是最新版本 v" + current[1], title, 0x40)
            return
        setup = download(*asset)
        os.startfile(str(setup), cwd=str(setup.parent))
    except Exception:
        user.MessageBoxW(None, "更新检查、下载校验或启动失败。原版未变。请稍后重试，或从 GitHub Releases 手动下载。", title, 0x30)


if __name__ == "__main__":
    main()
