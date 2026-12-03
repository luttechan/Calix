"""Windows process-bound access to the local Growth Tester."""
from hashlib import file_digest, sha256
import json
from pathlib import Path
from secrets import compare_digest
import sys
from time import time

from .secure_session import _protect

GRANT_SHA256 = "9f7d72c0866a2bfc0b2eab8cb63de8c4dd4421f0325eebb2060b7c38103b2e0a"
TOKEN_SHA256 = "1f7358a3b19ad513cb85165bec2cf1af399bb1b435d47f7d5aab0a70d1a6dbc4"
TOKEN_SIZE = 13571188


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

    def _valid(self, ticket):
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
            if image.stat().st_size != TOKEN_SIZE:
                return False
            with image.open("rb") as executable:
                return compare_digest(file_digest(executable, "sha256").hexdigest(), TOKEN_SHA256)
        except (KeyError, OSError, RuntimeError, TypeError, ValueError):
            return False

    def enable(self):
        self.ticket = next((path for path in self.folder.glob("focus-tester-*.dpapi") if self._valid(path)), None)
        self.require()

    def enabled(self):
        if self.ticket is not None and self._valid(self.ticket):
            return True
        self.ticket = None
        return False

    def require(self):
        if not self.enabled():
            raise ValueError("Open the Calix Growth Tester Token and select Enable.")
