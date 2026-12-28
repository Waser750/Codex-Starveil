"""Exercise release selection and package verification without opening an installer."""
import hashlib
import json
from pathlib import Path
import runpy
import unittest
import urllib.error
from unittest.mock import patch

api = runpy.run_path(str(Path(__file__).resolve().parents[1] / "windows/update.pyw"))
check, download = api["check"], api["download"]


class UpdateTest(unittest.TestCase):
    def setUp(self):
        self.url = "https://github.com/Waser750/Codex-Starveil/releases/download/v2.10.0/" + api["FILE"]
        self.asset = dict(browser_download_url=self.url, name=api["FILE"], state="uploaded",
                          digest="sha256:" + "a" * 64, size=8)
        self.release = dict(tag_name="v2.10.0", draft=False, prerelease=False, assets=[self.asset])

    def fetch(self, version):
        with patch.dict(check.__globals__, get=lambda *_: json.dumps(self.release)):
            return check(version)

    def test_versions(self):
        self.assertEqual(self.fetch("2.9.9"), (self.url, 8, "a" * 64))
        self.assertIsNone(self.fetch("2.10.0"))
        self.assertIsNone(self.fetch("3.0.0"))
        self.release["prerelease"] = True
        with self.assertRaises(ValueError):
            self.fetch("2.2.0")

    def test_require_exact_release(self):
        for field, bad in [("digest", ""), ("size", 0), ("size", 200000000),
                           ("state", "new"), ("browser_download_url", "https://example.org/setup.exe")]:
            with patch.dict(self.asset, {field: bad}), self.assertRaises(ValueError):
                self.fetch("2.2.3")
        self.release["assets"].append(self.asset)
        with self.assertRaises(ValueError):
            self.fetch("2.2.3")

    def test_invalid_bytes_rejected_before_writing(self):
        with patch.dict(download.__globals__, get=lambda *_: b"MZsample"):
            for size, digest in [(8, "0" * 64), (7, hashlib.sha256(b"MZsample").hexdigest())]:
                with self.assertRaises(ValueError):
                    download(self.url, size, digest)

    def test_quota(self):
        def get(url, limit):
            if url == api["API"]:
                raise urllib.error.HTTPError(url, 403, "rate limit", {}, None)
            self.assertEqual(url, self.url + ".sha256")
            return checksum

        with patch.dict(check.__globals__, get=get, public_tag=lambda: "v2.10.0"):
            self.assertIsNone(check("2.10.0"))
            checksum = ("a" * 64 + "  " + api["FILE"] + "\n").encode()
            self.assertEqual(check("2.9.9"), (self.url, None, "a" * 64))
            checksum = b"b" * 64 + b"  unrelated.exe"
            with self.assertRaises(ValueError):
                check("2.9.9")
