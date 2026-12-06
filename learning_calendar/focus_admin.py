"""Process-bound access to the Calix Master Developer Kit."""

from collections import deque
from hashlib import file_digest
import json
from pathlib import Path
import re
import sys
from time import time

from .master_protocol import PREFIX, read_badge_overrides, read_signed, set_badge_override
from .qa_badge import has_qa_badge
from .secure_db import atomic_write
from .secure_session import _protect

APPROVED_KIT_SHA256 = "55559268320f00a38839f21b152bd48bda04078c2bfbd265c568af29ffc87961"
_ID = re.compile(r"[0-9a-f]{32}")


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
        self.request_ids = deque(maxlen=128)

    def _valid(self, ticket, verify_file=False):
        try:
            if not APPROVED_KIT_SHA256 or not ticket.stem.startswith(PREFIX):
                return False
            record = read_signed(ticket, "pulse")
            pid = int(ticket.stem.removeprefix(PREFIX))
            if record["pid"] != pid or not 0 <= time() - record["time"] <= 6:
                return False
            image = _process_image(pid)
            if image is None or not image.is_absolute() or image != Path(record["exe"]):
                return False
            if verify_file:
                with image.open("rb") as executable:
                    return file_digest(executable, "sha256").hexdigest() == APPROVED_KIT_SHA256
            return True
        except (KeyError, OSError, RuntimeError, TypeError, ValueError):
            return False

    def enable(self):
        self.ticket = next((file for file in self.folder.glob(f"{PREFIX}*.dpapi") if self._valid(file, True)), None)
        if not self.ticket:
            raise ValueError("Calix Master Developer Kit에서 연결 대기를 켜세요.")

    def enabled(self):
        if self.ticket is not None and self._valid(self.ticket):
            return True
        self.ticket = None
        return False

    def poll(self, focus, enabled):
        if not enabled:
            self.ticket = None
        if not self.enabled():
            return {"enabled": False, "changed": False}
        ticket = self.ticket
        request = ticket.with_suffix(".request")
        if not request.is_file():
            return {"enabled": True, "changed": False}
        if not self._valid(ticket, True):
            self.ticket = None
            return {"enabled": False, "changed": False}

        identifier = None
        response = {}
        changed = False
        try:
            try:
                record = read_signed(request, "request")
            finally:
                request.unlink(missing_ok=True)
            if record["pid"] != int(ticket.stem.removeprefix(PREFIX)) or not 0 <= time() - record["time"] <= 8:
                return {"enabled": True, "changed": False}
            candidate = record["id"]
            if not isinstance(candidate, str) or not _ID.fullmatch(candidate) or candidate in self.request_ids:
                return {"enabled": True, "changed": False}
            identifier = candidate
            self.request_ids.append(identifier)
            action, value = record["action"], record["value"]
            if action in ("add", "remove", "set"):
                focus.adjust_test_points(action, value)
            elif action == "level":
                focus.set_tier_override(value)
            elif action in ("scenery", "hyper"):
                focus.set_test_days(action, value)
            elif action == "oath":
                focus.set_test_oath_hours(value)
            elif action in ("growth-rate", "growth-score"):
                focus.set_growth_preview(action, value)
            elif action == "badge":
                set_badge_override(focus.store(), value)
            elif action != "status":
                raise ValueError("Unknown Calix Master Developer Kit action.")
            changed = action != "status"
            rewards = focus.rewards()
            response["status"] = {
                "balance": rewards["paidBalance"], "level": focus.tier_override(), "visibleLevel": rewards["tier"] + 1,
                "score": rewards["stageGrowth"], "scenery": focus.test_days_override("scenery"),
                "hyper": focus.test_days_override("hyper"), "oath": focus.test_oath_hours(),
                "overrides": read_badge_overrides(focus.store()), "qa_tester": has_qa_badge(self.folder),
            }
        except (KeyError, OSError, RuntimeError, TypeError, ValueError) as error:
            response["error"] = str(error)
        if identifier is not None:
            try:
                atomic_write(ticket.with_suffix(".response"), _protect(json.dumps({"id": identifier, **response}).encode()))
            except (OSError, RuntimeError, ValueError):
                pass
        return {"enabled": True, "changed": changed}
