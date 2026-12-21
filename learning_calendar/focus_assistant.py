"""Data-only optional assistant appearance, scoped to the current Windows user."""

from base64 import b64encode
import json
import re
from pathlib import Path

from .secure_session import load_session

ARTWORK_NAME = "orchard-assistant-art.png"
ARRIVAL_NAME = "orchard-assistant-arrival.png"
ARTWORK_MAX_BYTES = 3 * 1024 * 1024
ARTWORK_PART_BYTES = 256 * 1024
_PNG_HEADER = b"\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR"
_ATLAS_SIZE = (1536).to_bytes(4, "big") + (1024).to_bytes(4, "big")
_COLOR = re.compile(r"#[0-9A-Fa-f]{6}")
_COLORS = ("hair", "shade", "highlight", "eyes", "jacket", "accent")


def load_assistant(folder: Path, *, _include_data=False, _include_arrival=True):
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
        # Accept the name stored by the original private installer as well.
        is_gana = name in ("예린", "가나")
        result = {"name": "가나" if is_gana else name, "style": style, **colors}
        if pack.get("artwork") is True:
            artwork = folder / ARTWORK_NAME
            if artwork.is_file() and 24 <= (size := artwork.stat().st_size) <= ARTWORK_MAX_BYTES:
                with artwork.open("rb") as stream:
                    if stream.read(24) == _PNG_HEADER + _ATLAS_SIZE:
                        result["atlasBytes"] = size
        if not _include_arrival:
            return result
        if pack.get("arrival") is True and is_gana:
            arrival = folder / ARRIVAL_NAME
            if arrival.is_file() and 24 <= (size := arrival.stat().st_size) <= 5 * 1024 * 1024:
                with arrival.open("rb") as stream:
                    header = stream.read(24)
                width, height = int.from_bytes(header[16:20], "big"), int.from_bytes(header[20:24], "big")
                if header.startswith(_PNG_HEADER) and 1024 <= width <= 2048 and 576 <= height <= 1152:
                    result["arrivalBytes"] = size
        if is_gana and result.get("atlasBytes") and not result.get("arrivalBytes"):
            sealed = Path(__file__).with_name("arrival.enc")
            if sealed.is_file() and 28 < sealed.stat().st_size <= 5 * 1024 * 1024:
                from hashlib import sha256
                from cryptography.exceptions import InvalidTag
                from cryptography.hazmat.primitives.ciphers.aead import AESGCM
                data = sealed.read_bytes()
                key = sha256(artwork.read_bytes()).digest()
                try:
                    frames = AESGCM(key).decrypt(data[:12], data[12:], b"Calix arrival v1")
                except InvalidTag:
                    return result
                result["arrivalBytes"] = len(frames)
                if _include_data:
                    result["_frames"] = frames
        return result
    except (OSError, RuntimeError, ValueError):
        return None

def read_assistant_art(folder: Path, offset, asset="orchard"):
    if type(offset) is not int or offset < 0 or offset % ARTWORK_PART_BYTES:
        raise ValueError("Invalid assistant artwork position.")
    if asset == "orchard":
        name, field = ARTWORK_NAME, "atlasBytes"
    elif asset == "arrival":
        name, field = ARRIVAL_NAME, "arrivalBytes"
    else:
        raise ValueError("Unknown assistant artwork.")
    # Reading one atlas chunk must not decode the separate arrival scene.
    pack = load_assistant(folder, _include_data=asset == "arrival", _include_arrival=asset == "arrival")
    if not pack or offset >= pack.get(field, 0):
        return None
    if "_frames" in pack:
        return b64encode(pack["_frames"][offset:offset + ARTWORK_PART_BYTES]).decode("ascii")
    with (folder / name).open("rb") as stream:
        stream.seek(offset)
        return b64encode(stream.read(ARTWORK_PART_BYTES)).decode("ascii")
