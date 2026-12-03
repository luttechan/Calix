"""Data-only optional assistant appearance, scoped to the current Windows user."""

from base64 import b64encode
import json
import re
from pathlib import Path

from .secure_session import load_session

ARTWORK_NAME = "orchard-assistant-art.png"
ARTWORK_MAX_BYTES = 3 * 1024 * 1024
ARTWORK_PART_BYTES = 256 * 1024
_PNG_HEADER = b"\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR"
_ATLAS_SIZE = (1536).to_bytes(4, "big") + (1024).to_bytes(4, "big")
_COLOR = re.compile(r"#[0-9A-Fa-f]{6}")
_COLORS = ("hair", "shade", "highlight", "eyes", "jacket", "accent")


def load_assistant(folder: Path):
    file = folder / "orchard-assistant.dpapi"
    try:
        if not file.is_file() or not 0 < file.stat().st_size <= 4096:
            return None
        raw = load_session(file)
        if not raw or len(raw) > 2048:
            return None
        pack = json.loads(raw)
        if not isinstance(pack, dict) or pack.get("schema") != 1:
            return None
        name = pack.get("name")
        if not isinstance(name, str) or not 1 <= len(name) <= 26 or any(not char.isprintable() for char in name):
            return None
        style = pack.get("style")
        if style not in ("twintails", "longhair"):
            return None
        colors = {key: pack.get(key) for key in _COLORS}
        if any(not isinstance(value, str) or not _COLOR.fullmatch(value) for value in colors.values()):
            return None
        result = {"name": name, "style": style, **colors}
        if pack.get("artwork") is True:
            artwork = folder / ARTWORK_NAME
            if artwork.is_file() and 24 <= (size := artwork.stat().st_size) <= ARTWORK_MAX_BYTES:
                with artwork.open("rb") as stream:
                    if stream.read(24) == _PNG_HEADER + _ATLAS_SIZE:
                        result["atlasBytes"] = size
        return result
    except (OSError, RuntimeError, ValueError):
        return None

def read_assistant_art(folder: Path, offset):
    if type(offset) is not int or offset < 0 or offset % ARTWORK_PART_BYTES:
        raise ValueError("Invalid assistant artwork position.")
    pack = load_assistant(folder)
    if not pack or offset >= pack.get("atlasBytes", 0):
        return None
    with (folder / ARTWORK_NAME).open("rb") as stream:
        stream.seek(offset)
        return b64encode(stream.read(ARTWORK_PART_BYTES)).decode("ascii")
