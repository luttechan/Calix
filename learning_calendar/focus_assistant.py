"""Data-only optional assistant appearance, scoped to the current Windows user."""

import json
import re
from pathlib import Path

from .secure_session import load_session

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
        return {"name": name, "style": style, **colors}
    except (OSError, RuntimeError, ValueError):
        return None
