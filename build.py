#!/usr/bin/env python3
"""Packs extension/ into wa-web-mobile.xpi."""
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "extension"
TARGET = ROOT / "wa-web-mobile.xpi"

version = json.loads((SOURCE / "manifest.json").read_text())["version"]
with zipfile.ZipFile(TARGET, "w", zipfile.ZIP_DEFLATED) as xpi:
    for path in sorted(p for p in SOURCE.rglob("*") if p.is_file()):
        xpi.write(path, path.relative_to(SOURCE))
print(f"Built {TARGET.name} {version}")
