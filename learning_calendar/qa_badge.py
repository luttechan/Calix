"""Signed, machine-and-user-specific Calix QA badge grants."""

from functools import lru_cache
from hashlib import sha256
import json
from pathlib import Path
import re
from subprocess import check_output, SubprocessError
import sys

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

FILENAME = "qa-tester.calixqa"
_LOCAL_FILENAME = "qa-tester-local.dpapi"
_LOCAL_DOMAIN = b"Calix QA badge local grant v1\0"
KEY_FILENAME = "qa-badge-issuer.dpapi"
PUBLIC_KEY = bytes.fromhex("fedacc0c9b58d529a2da73547e9f7f445a43028465e22421d9f9aaebcef210d8")
_DOMAIN = b"Calix QA Testers v1\0"
_CODE = re.compile(r"[0-9a-f]{64}")


@lru_cache(maxsize=1)
def recipient_code():
    if sys.platform != "win32":
        return ""
    import os
    import winreg
    from subprocess import CREATE_NO_WINDOW

    try:
        whoami = Path(os.environ["SystemRoot"]) / "System32" / "whoami.exe"
        output = check_output([str(whoami), "/user", "/fo", "csv", "/nh"],
                              creationflags=CREATE_NO_WINDOW, timeout=5)
        sid = re.search(rb"S-1-[0-9]+(?:-[0-9]+)+", output)
        if sid is None:
            return ""
        with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Cryptography",
                            0, winreg.KEY_READ | winreg.KEY_WOW64_64KEY) as key:
            machine, _ = winreg.QueryValueEx(key, "MachineGuid")
        if not isinstance(machine, str) or not machine.strip():
            return ""
        return sha256(_DOMAIN + sid[0] + b"\0" + machine.strip().lower().encode("ascii")).hexdigest()
    except (OSError, KeyError, ValueError, SubprocessError):
        return ""


def grant_message(code):
    if not isinstance(code, str) or not _CODE.fullmatch(code):
        raise ValueError("지급 코드를 확인하세요.")
    return _DOMAIN + code.encode("ascii")


def validate_grant(blob, code):
    if not code or not 0 < len(blob) <= 512:
        return False
    try:
        grant = json.loads(blob)
        if not isinstance(grant, dict) or set(grant) != {"recipient", "signature"} or grant["recipient"] != code:
            return False
        Ed25519PublicKey.from_public_bytes(PUBLIC_KEY).verify(bytes.fromhex(grant["signature"]), grant_message(code))
        return True
    except (InvalidSignature, TypeError, ValueError):
        return False


def read_grant(path):
    with Path(path).open("rb") as stream:
        return stream.read(513)


def set_local_qa(folder, enabled):
    from .secure_db import atomic_write
    from .secure_session import _protect

    folder = Path(folder)
    path = folder / _LOCAL_FILENAME
    if enabled:
        if has_qa_badge(folder):
            return
        code = recipient_code()
        if not code:
            raise ValueError("Windows 계정을 확인할 수 없습니다.")
        atomic_write(path, _protect(_LOCAL_DOMAIN + code.encode("ascii")))
    else:
        (folder / FILENAME).unlink(missing_ok=True)
        path.unlink(missing_ok=True)


def _local_receipt(folder):
    from .secure_session import _protect

    path = Path(folder) / _LOCAL_FILENAME
    try:
        with path.open("rb") as stream:
            blob = stream.read(4097)
        code = recipient_code()
        if code and 0 < len(blob) <= 4096 and _protect(blob, decrypt=True) == _LOCAL_DOMAIN + code.encode("ascii"):
            return sha256(blob).hexdigest()
    except (OSError, RuntimeError, ValueError):
        pass
    return None


def qa_badge_receipt(folder):
    local = _local_receipt(folder)
    if local:
        return local
    path = Path(folder) / FILENAME
    try:
        with path.open("rb") as stream:
            blob = stream.read(513)
            if validate_grant(blob, recipient_code()):
                import os

                revision = os.fstat(stream.fileno()).st_mtime_ns
                return sha256(blob + str(revision).encode("ascii")).hexdigest()
    except OSError:
        pass
    return None


def has_qa_badge(folder):
    return qa_badge_receipt(folder) is not None
