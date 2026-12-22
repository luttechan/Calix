"""Keep the cropped clock artwork in this profile, away from synced settings."""
from __future__ import annotations

import base64
import binascii
import hashlib
import json
import re

SCENES = ("auto", "morning", "noon", "sunset", "midnight", "metro", "peaks", "woods",
          "coast", "orbit", "glacier", "fields", "rain", "linen", "ink", "gradient", "photo")
FILTERS = ("original", "soft", "mono", "cinema", "warm", "dusk", "cool", "sepia")
RANGES = {"blur": (0, 24), "brightness": (35, 155), "contrast": (50, 160),
          "saturation": (0, 200), "shade": (0, 90)}
DEFAULT = dict(scene="auto", effect="original", blur=0, brightness=100, contrast=100,
               saturation=100, shade=18, flip=False, start="#193a62", end="#477e95",
               align="left", ink="white", photoKey="")
_STYLE = "home_clock_scene_v1"
_PHOTO = "home_clock_photo_v1"
PREFIX = "data:image/webp;base64,"
ERROR = "시계 배경을 확인하세요."
PHOTO_ERROR = "시계 배경 사진을 확인하세요."


def _check_image(value, exam=False):
    # Only opaque WebP frames exported from our fixed-ratio canvas.
    if not isinstance(value, str) or len(value) > 1_400_000 or not value.startswith(PREFIX):
        raise ValueError(PHOTO_ERROR)
    try:
        raw = base64.b64decode(value[len(PREFIX):], validate=True)
    except (ValueError, binascii.Error):
        raise ValueError(PHOTO_ERROR) from None
    size = opaque_webp_size(raw)
    heights = (1080, 810, 540) if exam else (672, 504, 336)
    if size not in tuple(zip((1920, 1440, 960), heights)):
        raise ValueError(PHOTO_ERROR)
    return hashlib.sha256(raw).hexdigest()


def opaque_webp_size(raw):
    if (len(raw) < 30 or raw[:4] != b"RIFF" or raw[8:12] != b"WEBP"
            or int.from_bytes(raw[4:8], "little") != len(raw) - 8):
        raise ValueError(PHOTO_ERROR)
    # WebView2 may include an sRGB profile before its opaque frame.
    offset = 12
    canvas = None
    if raw[12:16] == b"VP8X":
        if raw[16:24] != b"\x0a\x00\x00\x00\x20\x00\x00\x00" or raw[30:34] != b"ICCP":
            raise ValueError(PHOTO_ERROR)
        canvas = (1 + int.from_bytes(raw[24:27], "little"), 1 + int.from_bytes(raw[27:30], "little"))
        icc = int.from_bytes(raw[34:38], "little")
        if not 128 <= icc <= 65536 or raw[74:78] != b"acsp":
            raise ValueError(PHOTO_ERROR)
        offset = 38 + icc + icc % 2
    frame = raw[offset:]
    length = int.from_bytes(frame[4:8], "little")
    if length < 10 or length + length % 2 + 8 != len(frame):
        raise ValueError(PHOTO_ERROR)
    if frame[:4] == b"VP8 " and frame[11:14] == b"\x9d\x01\x2a" and not frame[8] & 1:
        size = int.from_bytes(frame[14:16], "little"), int.from_bytes(frame[16:18], "little")
    elif frame[:4] == b"VP8L" and frame[8] == 47:
        bits = int.from_bytes(frame[9:13], "little")
        size = 1 + (bits & 16383), 1 + ((bits >> 14) & 16383)
    else:
        raise ValueError(PHOTO_ERROR)
    if canvas is not None and canvas != size:
        raise ValueError(PHOTO_ERROR)
    return size


def _validated(obj):
    if not isinstance(obj, dict) or set(obj) != set(DEFAULT):
        raise ValueError(ERROR)
    if (obj["scene"] not in SCENES or obj["effect"] not in FILTERS
            or obj["align"] not in ("left", "right") or obj["ink"] not in ("white", "black")
            or type(obj["flip"]) is not bool
            or any(type(obj[k]) is not int or not lo <= obj[k] <= hi for k, (lo, hi) in RANGES.items())
            or any(not isinstance(obj[k], str) or not re.fullmatch("#[0-9a-fA-F]{6}", obj[k])
                   for k in ("start", "end"))
            or not isinstance(obj["photoKey"], str)
            or obj["photoKey"] and not re.fullmatch("[a-f0-9]{64}", obj["photoKey"])
            or obj["scene"] == "photo" and not obj["photoKey"]):
        raise ValueError(ERROR)
    return dict(obj)


def _meta(key, exam):
    return key.replace("home_", "exam_") if exam else key


def read(store, exam=False):
    try:
        return _validated(json.loads(store.get_meta(_meta(_STYLE, exam))))
    except (ValueError, TypeError, RecursionError):
        return dict(DEFAULT)


def photo(store, key, exam=False):
    if not key or key != read(store, exam)["photoKey"]:
        raise ValueError(PHOTO_ERROR)
    data = store.get_meta(_meta(_PHOTO, exam))
    if _check_image(data, exam) != key:
        raise ValueError(PHOTO_ERROR)
    return data


def save(store, style, image=None, exam=False):
    """Caller owns the transaction. No bytes are sent for a filter-only edit."""
    if not isinstance(style, dict):
        raise ValueError(ERROR)
    previous = read(store, exam)["photoKey"]
    if previous != style.get("photoKey"):
        raise ValueError("시계 배경이 바뀌었습니다. 편집 창을 다시 여세요.")
    if image is not None:
        key = "" if image == "" else _check_image(image, exam)
        style = dict(style, photoKey=key)
    checked = _validated(style)
    if image is not None:
        store.set_meta(_meta(_PHOTO, exam), image, _commit=False)
    store.set_meta(_meta(_STYLE, exam), json.dumps(checked, separators=(",", ":")), _commit=False)


def export_scene(store, exam=False):
    style = read(store, exam)
    key = style["photoKey"]
    return {"settings": style, "photo": photo(store, key, exam) if key else ""}


def validate_scene(value, exam=False):
    if not isinstance(value, dict) or set(value) != {"settings", "photo"}:
        raise ValueError(ERROR)
    style = _validated(value["settings"])
    data = value["photo"]
    if ("" if data == "" else _check_image(data, exam)) != style["photoKey"]:
        raise ValueError(PHOTO_ERROR)
    return value


def restore_scene(store, value, exam=False):
    checked = validate_scene(value, exam)
    store.set_meta(_meta(_STYLE, exam), json.dumps(checked["settings"], separators=(",", ":")), _commit=False)
    store.set_meta(_meta(_PHOTO, exam), checked["photo"], _commit=False)
