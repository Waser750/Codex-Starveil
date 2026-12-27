"""Build the deterministic desktop payload from reviewed sources and local artwork."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
ART = ROOT / "wallpapers"
SCENES = {"fjord": (16, 76), "ink": (12, 78), "orbit": (13, 86)}


def palette(scene, shade, alpha):
    css = (ART / scene / "theme.css").read_text("utf-8").split("}", 1)[0]
    raw = dict(re.findall(r"--([\w-]+):([^;\n}]+)", css))
    keys = ("text", "bright", "secondary", "accent", "bubble", "cap", "editor",
            "code", "inline", "ring", "active", "added", "removed", "syntax", "panel")

    def rgb(value):
        return " ".join(str(ch) for ch in bytes.fromhex(value.removeprefix("#")))

    t = {key: raw[key] for key in keys}
    t.update(hint=raw["muted"], base=raw["sum-base"], side=rgb(raw["side-bg"]),
             card=rgb(raw["card"]), on=raw["on-accent"], width=raw["thread"],
             item=int(raw["item"][:-2]), radius=int(raw["radius"][:-2]),
             protect=float(raw["protect"]), shade=shade, alpha=alpha)
    return t


def webp(path):
    image = path.read_bytes()
    if image[:4] != b"RIFF" or image[8:12] != b"WEBP":
        raise ValueError(f"Expected WebP: {path.name}")
    return base64.b64encode(image).decode("ascii")


def bundle():
    themes = {n: palette(n, *values) for n, values in SCENES.items()}
    images = {"snow": {"thumb": webp(ART / "default-thumb.webp")}}
    for name in themes:
        images[name] = {key: webp(ART / name / (key + ".webp")) for key in ("thumb", "wall")}
    styles = "\n".join((SRC / f).read_text("utf-8") for f in
                       ("surfaces.css", "shell.css", "settings.css", "details.css"))
    code = (SRC / "skin.js").read_text("utf-8")
    for marker, obj in (("/*PALETTE*/{}", themes), ("/*SCENES*/{}", images),
                        ("/*SETTINGS*/''", styles)):
        if code.count(marker) != 1:
            raise ValueError(f"Missing or repeated source marker: {marker}")
        code = code.replace(marker, json.dumps(obj, separators=(",", ":")))
    return code.encode("utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="compare only, do not write")
    args = parser.parse_args()
    data = bundle()
    out = ROOT / "sky.js"
    subprocess.run(["node", "--check", "-"], input=data, check=True)
    if args.check:
        if out.read_bytes() != data:
            raise SystemExit("sky.js differs from sources. Run python build.py.")
    elif not out.exists() or data != out.read_bytes():
        with tempfile.TemporaryDirectory(dir=ROOT, prefix=".starveil-") as tmp:
            stage = Path(tmp) / "sky.js"
            stage.write_bytes(data)
            stage.replace(out)
    print(out.name, len(data), hashlib.sha256(data).hexdigest())


if __name__ == "__main__":
    main()
