"""Bounded stdio input without a blocked Python reader at interpreter exit."""

import json
import os
import sys
from time import monotonic
from PySide6.QtCore import QObject, QTimer


class StdioInput(QObject):
    def __init__(self, receive, report_error, parent=None):
        super().__init__(parent)
        self.receive = receive
        self.report_error = report_error
        self.buffer = bytearray()
        self.fd = sys.stdin.fileno()
        self.closed = False
        if os.name == "nt":
            import ctypes
            import msvcrt
            from ctypes import wintypes

            self.ctypes = ctypes
            self.wintypes = wintypes
            self.kernel = ctypes.WinDLL("kernel32", use_last_error=True)
            self.kernel.PeekNamedPipe.argtypes = [
                wintypes.HANDLE,
                ctypes.c_void_p,
                wintypes.DWORD,
                ctypes.c_void_p,
                ctypes.POINTER(wintypes.DWORD),
                ctypes.c_void_p,
            ]
            self.kernel.PeekNamedPipe.restype = wintypes.BOOL
            self.handle = msvcrt.get_osfhandle(self.fd)
        else:
            os.set_blocking(self.fd, False)
        self.timer = QTimer(self)
        self.last_read = monotonic()
        self.timer.setInterval(2)
        self.timer.timeout.connect(self.poll)
        self.timer.start()

    def stop(self):
        self.closed = True
        self.timer.stop()

    def eof(self):
        self.stop()
        self.receive(dict(id=0, method="quit", params={}))

    def poll(self):
        if self.closed:
            return
        # Keep bursts (startup, edits, document chunks) responsive. Back
        # off after idle instead of probing an empty pipe 125 times/s.
        idle = monotonic() - self.last_read
        delay = 2 if idle < .08 else 8 if idle < .45 else 24 if idle < 2 else 40
        if self.timer.interval() != delay:
            self.timer.setInterval(delay)
        budget = 256 * 1024
        while budget > 0:
            count = min(budget, 65536)
            if os.name == "nt":
                available = self.wintypes.DWORD()
                if not self.kernel.PeekNamedPipe(
                    self.handle, None, 0, None, self.ctypes.byref(available), None
                ):
                    self.eof()
                    return
                if not available.value:
                    return
                count = min(count, available.value)
            try:
                chunk = os.read(self.fd, count)
            except BlockingIOError:
                return
            except OSError:
                self.eof()
                return
            if not chunk:
                self.eof()
                return
            self.last_read = monotonic()
            if self.timer.interval() != 2:
                self.timer.setInterval(2)
            budget -= len(chunk)
            self.buffer.extend(chunk)
            while b"\n" in self.buffer:
                line, _, self.buffer = self.buffer.partition(b"\n")
                if len(line) > 2 * 1024 * 1024:
                    self.report_error("요청이 너무 큽니다.")
                    continue
                try:
                    request = json.loads(line)
                    if not isinstance(request, dict):
                        raise ValueError()
                except (ValueError, UnicodeError, RecursionError):
                    self.report_error("요청 형식을 확인하세요.")
                    continue
                self.receive(request)
                if self.closed:
                    return
            if len(self.buffer) > 2 * 1024 * 1024:
                self.report_error("요청이 너무 큽니다.")
                self.eof()
                return
