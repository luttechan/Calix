"""Process-bound access to the Calix Master Developer Kit."""

from collections import deque
from hashlib import file_digest
import json
from pathlib import Path
import re
import sys
from time import time

from .master_protocol import PREFIX, read_badge_overrides, read_signed, set_badge_override
from .qa_badge import has_qa_badge, set_local_qa
from .secure_db import atomic_write
from .secure_session import _protect

APPROVED_KIT_SHA256 = "d962dc63d85edf6c3ca9d33c98d6d69d4c22a3216e04a4dabf83598b23ad3902"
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


def _host_identity(pid):
    if sys.platform != "win32":
        return None
    import _winapi
    from ctypes import POINTER, WinDLL, byref, wintypes
    from multiprocessing.connection import PipeConnection

    server_pid = wintypes.ULONG()
    server = WinDLL("kernel32", use_last_error=True).GetNamedPipeServerProcessId
    server.argtypes = [wintypes.HANDLE, POINTER(wintypes.ULONG)]
    server.restype = wintypes.BOOL
    try:
        handle = _winapi.CreateFile(
            rf"\\.\pipe\calix-master-auth-{pid}", _winapi.GENERIC_READ, 0, 0,
            _winapi.OPEN_EXISTING, _winapi.FILE_FLAG_OVERLAPPED, 0,
        )
        with PipeConnection(handle, writable=False) as connection:
            if not server(handle, byref(server_pid)) or server_pid.value != pid or not connection.poll(.3):
                return None
            key = connection.recv_bytes(64)
            if re.fullmatch(rb"[0-9a-f]{64}", key):
                return bytes.fromhex(key.decode("ascii"))
    except (OSError, ValueError, EOFError):
        pass
    return None


class FocusAdmin:
    def __init__(self, folder):
        self.folder = Path(folder)
        self.ticket = None
        self.session = None
        self.request_ids = deque(maxlen=128)

    def _valid(self, ticket, verify_file=False):
        try:
            if not APPROVED_KIT_SHA256 or not ticket.stem.startswith(PREFIX):
                return None
            pid = int(ticket.stem.removeprefix(PREFIX))
            image = _process_image(pid)
            if image is None or not image.is_absolute():
                return None
            session = self.session
            if verify_file or session is None or session[:2] != (pid, image):
                with image.open("rb") as executable:
                    if file_digest(executable, "sha256").hexdigest() != APPROVED_KIT_SHA256:
                        return None
                public_key = _host_identity(pid)
            else:
                public_key = session[2]
            if public_key is None:
                return None
            record = read_signed(ticket, "pulse", public_key)
            if record["pid"] == pid and 0 <= time() - record["time"] <= 6 and image == Path(record["exe"]):
                self.session = pid, image, public_key
                return public_key
        except (KeyError, OSError, RuntimeError, TypeError, ValueError):
            pass
        return None

    def _request(self, request, ticket, public_key):
        try:
            record = read_signed(request, "request", public_key)
        finally:
            request.unlink(missing_ok=True)
        if record["pid"] != int(ticket.stem.removeprefix(PREFIX)) or not 0 <= time() - record["time"] <= 8:
            return None
        candidate = record["id"]
        if not isinstance(candidate, str) or not _ID.fullmatch(candidate) or candidate in self.request_ids:
            return None
        self.request_ids.append(candidate)
        return record

    def _reply(self, path, identifier, response):
        try:
            atomic_write(path, _protect(json.dumps({"id": identifier, **response}).encode()))
        except (OSError, RuntimeError, ValueError):
            pass

    def poll_qa(self):
        for request in self.folder.glob(f"{PREFIX}*.qa-request"):
            ticket = request.with_suffix(".dpapi")
            public_key = self._valid(ticket, True)
            if public_key is None:
                continue
            identifier = None
            response = {}
            try:
                record = self._request(request, ticket, public_key)
                if record is None:
                    continue
                identifier = record["id"]
                action = record["action"]
                if action not in ("qa-grant", "qa-revoke"):
                    raise ValueError("Unknown QA badge action.")
                set_local_qa(self.folder, action == "qa-grant")
                response["status"] = has_qa_badge(self.folder)
            except (KeyError, OSError, RuntimeError, TypeError, ValueError) as error:
                response["error"] = str(error)
            if identifier is not None:
                self._reply(request.with_suffix(".qa-response"), identifier, response)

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
        public_key = self._valid(ticket, True)
        if public_key is None:
            self.ticket = None
            return {"enabled": False, "changed": False}

        identifier = None
        response = {}
        changed = False
        try:
            record = self._request(request, ticket, public_key)
            if record is None:
                return {"enabled": True, "changed": False}
            identifier = record["id"]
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
            self._reply(ticket.with_suffix(".response"), identifier, response)
        return {"enabled": True, "changed": changed}
