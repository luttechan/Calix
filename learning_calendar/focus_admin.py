"""Windows process-bound access to the local Growth Tester."""
from hashlib import file_digest, sha256
import json
from pathlib import Path
from secrets import compare_digest
import sys
from time import time

from .secure_db import atomic_write
from .secure_session import _protect

GRANT_SHA256 = "244e592c9af0af2d8855760ca343f4aa0a032f8f848b910032c8e3e24b26b748"
CURRENT_TOKEN_SIZE = 13581845
APPROVED_TOKENS = {
    13_578_577: "a2cbce200828b76d194fb61e1315230f8144388bb0658ef12fff52d276071c98",
    13580358: "ebb832c18c61e183eea9a3b6d5958ddc47c1f2dde0c601b805debf5fd127fe0a",
    CURRENT_TOKEN_SIZE: "22b7439edd283638a32ed75ce086025f0c0ff511bd7f6e7bef2cfa05dbbb5052",
}


def _process_image(pid):
    if sys.platform != "win32" or not 0 < pid <= 0xFFFFFFFF:
        return None
    from ctypes import POINTER, WinDLL, byref, create_unicode_buffer, wintypes

    kernel = WinDLL("kernel32", use_last_error=True)
    kernel.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    kernel.OpenProcess.restype = wintypes.HANDLE
    kernel.CloseHandle.argtypes = [wintypes.HANDLE]
    kernel.QueryFullProcessImageNameW.argtypes = [
        wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR, POINTER(wintypes.DWORD),
    ]
    kernel.QueryFullProcessImageNameW.restype = wintypes.BOOL
    handle = kernel.OpenProcess(0x1000, False, pid)
    if not handle:
        return None
    try:
        buffer = create_unicode_buffer(32768)
        length = wintypes.DWORD(len(buffer))
        if kernel.QueryFullProcessImageNameW(handle, 0, buffer, byref(length)):
            return Path(buffer.value)
    finally:
        kernel.CloseHandle(handle)
    return None


class FocusAdmin:
    def __init__(self, folder):
        self.folder = Path(folder)
        self.ticket = None

    def _valid(self, ticket, verify_file=False, *, current_only=False):
        try:
            with ticket.open("rb") as file:
                encrypted = file.read(4097)
            if not 0 < len(encrypted) <= 4096:
                return False
            record = json.loads(_protect(encrypted, decrypt=True))
            if not 0 <= time() - record["time"] <= 4:
                return False
            grant = bytes.fromhex(record["grant"])
            if not compare_digest(sha256(grant).hexdigest(), GRANT_SHA256):
                return False
            pid = int(ticket.stem.removeprefix("focus-tester-"))
            image = _process_image(pid)
            if image is None or image != Path(record["exe"]) or not image.is_absolute():
                return False
            size = image.stat().st_size
            if current_only and size != CURRENT_TOKEN_SIZE:
                return False
            approved_hash = APPROVED_TOKENS.get(size)
            if approved_hash is None:
                return False
            if verify_file:
                with image.open("rb") as executable:
                    return compare_digest(file_digest(executable, "sha256").hexdigest(), approved_hash)
            return True
        except (KeyError, OSError, RuntimeError, TypeError, ValueError):
            return False

    def enable(self):
        candidates = list(self.folder.glob("focus-tester-*.dpapi"))
        self.ticket = next((path for path in candidates if self._valid(path, True, current_only=True)), None)
        if self.ticket is None:
            self.ticket = next((path for path in candidates if self._valid(path, True)), None)
        self.require()

    def enabled(self):
        if self.ticket is not None and self._valid(self.ticket):
            return True
        self.ticket = None
        return False

    def require(self):
        if not self.enabled():
            raise ValueError("Open the Calix Growth Tester Token and select Enable.")

    def poll(self, focus, enabled):
        if not enabled:
            self.ticket = None
        if not self.enabled():
            return {"enabled": False, "changed": False}
        ticket = self.ticket
        request = ticket.with_suffix(".request")
        try:
            with request.open("rb") as file:
                raw = file.read(4097)
        except OSError:
            return {"enabled": True, "changed": False}
        if not self._valid(ticket, True):
            self.ticket = None
            return {"enabled": False, "changed": False}
        request.unlink(missing_ok=True)
        identifier = None
        response = {}
        changed = False
        try:
            if not 0 < len(raw) <= 4096:
                raise ValueError("Invalid tester request.")
            record = json.loads(_protect(raw, decrypt=True))
            grant = bytes.fromhex(record["grant"])
            if not compare_digest(sha256(grant).hexdigest(), GRANT_SHA256) or not 0 <= time() - record["time"] <= 8:
                raise ValueError("Tester request expired. Try again.")
            identifier = record["id"]
            if not isinstance(identifier, str) or len(identifier) != 32:
                return {"enabled": True, "changed": False}
            action, value = record["action"], record["value"]
            if action in ("add", "remove", "set"):
                focus.adjust_test_points(action, value)
            elif action == "level":
                focus.set_tier_override(value)
            elif action in ("scenery", "hyper"):
                focus.set_test_days(action, value)
            elif action == "oath":
                focus.set_test_oath_hours(value)
            elif action != "status":
                raise ValueError("Unknown tester action.")
            rewards = focus.rewards()
            changed = action != "status"
            response["status"] = {
                "balance": rewards["paidBalance"], "level": focus.tier_override(),
                "scenery": focus.test_days_override("scenery"), "hyper": focus.test_days_override("hyper"),
                "oath": focus.test_oath_hours(),
            }
        except (KeyError, OSError, RuntimeError, TypeError, ValueError) as error:
            response["error"] = str(error)
        if identifier is not None:
            try:
                atomic_write(ticket.with_suffix(".response"), _protect(json.dumps({"id": identifier, **response}).encode()))
            except (OSError, RuntimeError, ValueError):
                pass
        return {"enabled": True, "changed": changed}
