"""Pin the exact, confirmed Windows records until the new profile is durable.

No directory removal, globs or paths from a UI request. A Windows handle grants
delete-on-close only after activation, and denies writes/replacement during the
last byte comparison. On a failure before activation we just close the handles.
"""
from __future__ import annotations

import ctypes
from ctypes import wintypes as w
from contextlib import ExitStack
import hashlib
import os
from pathlib import Path


class FileInfo(ctypes.Structure):
    _fields_ = [
        ("attr", w.DWORD), ("created", w.FILETIME), ("access", w.FILETIME),
        ("modified", w.FILETIME), ("volume", w.DWORD), ("sizeHi", w.DWORD),
        ("sizeLo", w.DWORD), ("links", w.DWORD), ("indexHi", w.DWORD), ("indexLo", w.DWORD),
    ]


def _win_api():
    dll = ctypes.WinDLL("kernel32", use_last_error=True)
    def function(name, result, *args):
        fn = getattr(dll, name)
        fn.argtypes = args
        fn.restype = result
        return fn
    return (
        function("CreateFileW", w.HANDLE, w.LPCWSTR, w.DWORD, w.DWORD,
                 ctypes.c_void_p, w.DWORD, w.DWORD, w.HANDLE),
        function("GetFileInformationByHandle", w.BOOL, w.HANDLE, ctypes.POINTER(FileInfo)),
        function("ReadFile", w.BOOL, w.HANDLE, ctypes.c_void_p, w.DWORD,
                 ctypes.POINTER(w.DWORD), ctypes.c_void_p),
        function("SetFileInformationByHandle", w.BOOL, w.HANDLE, ctypes.c_int, ctypes.c_void_p, w.DWORD),
        function("CloseHandle", w.BOOL, w.HANDLE),
    )


class PinnedRecords(ExitStack):
    """Windows only. Other platforms continue to support a read-only import."""
    def __init__(self):
        super().__init__()
        if os.name != "nt":
            raise OSError("This transfer requires Windows file sharing.")
        self.open, self.info, self.read, self.set_info, self.release = _win_api()
        self.buffer = ctypes.create_string_buffer(1024 * 1024)
        self.handles = []

    def pin(self, path: Path, expected: bytes, *, original=False):
        # GENERIC_READ, DELETE only on 1.x, FILE_SHARE_READ, OPEN_EXISTING,
        # FILE_FLAG_OPEN_REPARSE_POINT. Reject aliases rather than follow them.
        access = 0x80000000 | (0x10000 if original else 0)
        handle = self.open(str(path), access, 1, None, 3, 0x00200000, None)
        if handle == w.HANDLE(-1).value:
            raise ctypes.WinError(ctypes.get_last_error())
        self.callback(self.release, handle)
        item = FileInfo()
        if not self.info(handle, ctypes.byref(item)):
            raise ctypes.WinError(ctypes.get_last_error())
        if item.links != 1 or item.attr & (0x400 | 0x10) or (original and item.attr & 1):
            raise OSError("Invalid record type")
        value = hashlib.sha256()
        count = w.DWORD()
        while True:
            if not self.read(handle, self.buffer, len(self.buffer), ctypes.byref(count), None):
                raise ctypes.WinError(ctypes.get_last_error())
            if not count.value:
                break
            value.update(memoryview(self.buffer)[:count.value])
        if value.digest() != expected:
            raise ValueError("Record changed")
        if original:
            self.handles.append(handle)

    def _disposition(self, handle, enabled):
        # FileDispositionInfo. The name is retired when the last handle closes.
        flag = w.BOOL(enabled)
        if not self.set_info(handle, 4, ctypes.byref(flag), ctypes.sizeof(flag)):
            raise ctypes.WinError(ctypes.get_last_error())

    def retire(self):
        marked = []
        try:
            for handle in self.handles:
                self._disposition(handle, True)
                marked.append(handle)
        except OSError:
            # Cancel pending disposition before releasing any handles. If a
            # driver refuses cancellation the committed backup is still intact.
            for handle in reversed(marked):
                try:
                    self._disposition(handle, False)
                except OSError:
                    pass
            raise
