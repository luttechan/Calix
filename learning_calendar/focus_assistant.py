"""Data-only optional assistant appearance, scoped to the current Windows user."""

from base64 import b64encode
from hashlib import sha256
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


# Master Developer Kit 1.0.4 writes all three files for the current Windows user.
# Check the raw marker before the legacy display-name mapping in load_assistant.
_KIT_PACK = dict(schema=1, artwork=True, arrival=True, name="가나", style="longhair",
                 hair="#42343D", shade="#231D29", highlight="#A85565", eyes="#ED4D63",
                 jacket="#493B45", accent="#D94755")
_KIT_FILES = {
    ARTWORK_NAME: (ARTWORK_MAX_BYTES, "1766cc5f7bdba7128bd055148cab815e9c7787c77e6a7a24f24534d4a9b8d3eb"),
    ARRIVAL_NAME: (5 * 1024 * 1024, "036f5af1c1819eaba2238c71e49c2ddf292eb60bbc3a07f4dbb8444a153a9111"),
}


def _marker(folder: Path):
    file = folder / "orchard-assistant.dpapi"
    try:
        if file.is_symlink() or not file.is_file() or not 0 < file.stat().st_size <= 4096:
            return None
        raw = load_session(file)
        if not raw or len(raw) > 2048:
            return None
        pack = json.loads(raw)
        if isinstance(pack, dict) and type(pack.get("schema")) is int and pack["schema"] == 1:
            return pack
    except (OSError, RuntimeError, ValueError):
        pass
    return None


def has_gana_patch(folder: Path) -> bool:
    pack = _marker(folder)
    if pack != _KIT_PACK or pack["artwork"] is not True or pack["arrival"] is not True:
        return False
    try:
        for name, (limit, digest) in _KIT_FILES.items():
            path = folder / name
            if path.is_symlink() or not path.is_file() or not 24 <= path.stat().st_size <= limit:
                return False
            with path.open("rb") as stream:
                if sha256(stream.read(limit + 1)).hexdigest() != digest:
                    return False
    except OSError:
        return False
    return True


def available_assistant(folder: Path, *, include_arrival=True):
    pack = load_assistant(folder, _include_arrival=include_arrival)
    if pack and pack.get("name") == "가나" and not has_gana_patch(folder):
        return None
    return pack


def load_assistant(folder: Path, *, _include_data=False, _include_arrival=True):
    pack = _marker(folder)
    if not pack:
        return None
    try:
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
