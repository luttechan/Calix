"""Internal Master Developer Kit protocol and protected badge catalog."""

import json
from time import sleep
from functools import lru_cache
from pathlib import Path

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

from .qa_badge import PUBLIC_KEY
from .secure_db import atomic_write
from .secure_session import _protect

PREFIX = "calix-master-"
REQUEST_TTL = 8
_DOMAIN = b"Calix Master Developer Kit v1\0"


@lru_cache(maxsize=1)
def badge_catalog():
    catalog = Path(__file__).with_name("orchard_badge_catalog.json")
    return json.loads(catalog.read_text(encoding="utf-8"))


def _message(payload):
    return _DOMAIN + json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


def write_packet(path, data):
    # Windows can reject replacement while another process reads the published file.
    for attempt in range(5):
        try:
            atomic_write(path, data)
            return
        except PermissionError as error:
            if getattr(error, "winerror", None) not in (5, 32, 33) or attempt == 4:
                raise
            sleep(.025 * (attempt + 1))


def write_signed(path, payload, key):
    packet = {"payload": payload, "signature": key.sign(_message(payload)).hex()}
    write_packet(path, _protect(json.dumps(packet, ensure_ascii=False).encode("utf-8")))


def read_signed(path, kind, public_key=None):
    with path.open("rb") as stream:
        raw = stream.read(4097)
    if not 0 < len(raw) <= 4096:
        raise ValueError("Invalid Kit packet.")
    try:
        packet = json.loads(_protect(raw, decrypt=True))
        payload = packet["payload"]
        if not isinstance(payload, dict) or payload.get("kind") != kind:
            raise ValueError("Invalid Kit message.")
        Ed25519PublicKey.from_public_bytes(public_key or PUBLIC_KEY).verify(bytes.fromhex(packet["signature"]), _message(payload))
        return payload
    except (InvalidSignature, KeyError, TypeError) as error:
        raise ValueError("Invalid Kit signature.") from error


def read_badge_overrides(store):
    try:
        record = json.loads(store.get_meta("focus_master_badges", "{}"))
        allowed = badge_catalog()
        if isinstance(record, dict):
            return {key: value for key, value in record.items() if key in allowed and value in ("grant", "revoke")}
    except (OSError, TypeError, ValueError):
        pass
    return {}


def set_badge_override(store, value):
    if not isinstance(value, dict) or set(value) != {"badge", "state"}:
        raise ValueError("배지와 지급 상태를 선택하세요.")
    badge, state = value["badge"], value["state"]
    if not isinstance(badge, str) or badge not in badge_catalog() or state not in ("grant", "revoke", "auto"):
        raise ValueError("배지와 지급 상태를 확인하세요.")
    overrides = read_badge_overrides(store)
    if state == "auto":
        overrides.pop(badge, None)
    else:
        overrides[badge] = state
    store.set_meta("focus_master_badges", json.dumps(overrides))
