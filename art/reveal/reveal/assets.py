"""Fetches free CC0 materials and night skies from Poly Haven, once, into a cache outside the repo.

Nothing downloaded is committed. Every asset used is credited in DESIGN.md section 12.
"""

import json
import os
import urllib.request
from pathlib import Path

API = "https://api.polyhaven.com"
CACHE = Path(os.environ.get("STRAE_REVEAL_CACHE", Path.home() / ".cache" / "strae-reveal"))
# Poly Haven asks for a user agent that says who is calling.
HEADERS = {"User-Agent": "strae-reveal-render/1.0 (github.com/IsharDhaul/Strae)"}


def _get(url: str) -> bytes:
    request = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(request, timeout=120) as response:
        return response.read()


def _files(asset: str) -> dict:
    path = CACHE / "index" / f"{asset}.json"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(_get(f"{API}/files/{asset}"))
    return json.loads(path.read_text())


def _fetch(url: str, folder: str) -> Path:
    path = CACHE / folder / url.rsplit("/", 1)[-1]
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        part = path.with_suffix(path.suffix + ".part")
        part.write_bytes(_get(url))
        part.rename(path)
    return path


def sky(asset: str, size: str = "4k") -> Path:
    """A captured sky to light and reflect with, as an .exr or .hdr file."""
    sizes = _files(asset)["hdri"]
    formats = sizes[size if size in sizes else sorted(sizes)[0]]
    kind = "exr" if "exr" in formats else "hdr"
    return _fetch(formats[kind]["url"], f"skies/{asset}")


# Our name for each picture of a material, and the names Poly Haven files it under.
MAPS = {
    "colour": ("Diffuse", "diff", "Color", "col"),
    "rough": ("Rough", "rough"),
    "normal": ("nor_gl",),
    "height": ("Displacement", "disp"),
    "metal": ("Metal", "metal"),
    "ao": ("AO", "ao"),
}


def material(asset: str, size: str = "4k") -> dict[str, Path]:
    """The scanned pictures of one material: colour, roughness, bumps and height where it has them."""
    files = _files(asset)
    found: dict[str, Path] = {}
    for ours, theirs in MAPS.items():
        for name in theirs:
            sizes = files.get(name)
            if not sizes:
                continue
            formats = sizes[size if size in sizes else sorted(sizes)[-1]]
            # Heights lose their fine steps as JPEG, so take the lossless file for those.
            order = ("exr", "png", "jpg") if ours == "height" else ("jpg", "png", "exr")
            kind = next(k for k in order if k in formats)
            found[ours] = _fetch(formats[kind]["url"], f"materials/{asset}")
            break
    return found
