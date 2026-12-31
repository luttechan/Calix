"""Windows session, sleep clock and active study timer power requests."""

import logging
import sys


ES_CONTINUOUS = 0x80000000
ES_SYSTEM_REQUIRED = 0x00000001
ES_DISPLAY_REQUIRED = 0x00000002


class TimerPower:
    """Owned by the engine's Qt thread, independent of webview visibility."""

    def __init__(self, set_state=None):
        if set_state is None and sys.platform == "win32":
            from ctypes import WinDLL
            from ctypes.wintypes import DWORD

            set_state = WinDLL("kernel32").SetThreadExecutionState
            set_state.argtypes = [DWORD]
            set_state.restype = DWORD
        self._set = set_state
        self._previous = None
        self._reported = False

    def __call__(self, active):
        if self._set is None or active == (self._previous is not None):
            return
        flags = ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED if active else self._previous
        previous = self._set(ES_CONTINUOUS | flags)
        if not previous:
            if not self._reported:
                logging.warning("Could not change the Windows timer power request")
                self._reported = True
            return
        self._reported = False
        self._previous = previous if active else None


def make_sleep_clock():
    if sys.platform != "win32":
        return lambda: 0.0

    from ctypes import POINTER, WinDLL, byref, c_uint64

    kernel = WinDLL("kernel32")
    from ctypes.wintypes import BOOL

    elapsed = kernel.GetTickCount64
    elapsed.argtypes = []
    elapsed.restype = c_uint64
    awake = kernel.QueryUnbiasedInterruptTime
    awake.argtypes = [POINTER(c_uint64)]
    awake.restype = BOOL
    last = 0.0

    def sleep_seconds():
        nonlocal last
        active = c_uint64()
        total = elapsed() / 1000
        if awake(byref(active)):
            last = total - active.value / 10_000_000
        return last

    return sleep_seconds


def make_session_lock_check():
    if sys.platform != "win32":
        return lambda: False

    from ctypes import POINTER, Structure, WinDLL, byref, c_int64, c_void_p, cast, sizeof
    from ctypes.wintypes import BOOL, DWORD, LONG

    class SessionData(Structure):
        # The native structure is 8-byte aligned because its tail contains LARGE_INTEGERs.
        _fields_ = [("id", DWORD), ("state", LONG), ("flags", LONG), ("alignment", c_int64)]

    class SessionInfo(Structure):
        _fields_ = [("level", DWORD), ("data", SessionData)]

    wts = WinDLL("wtsapi32")
    query = wts.WTSQuerySessionInformationW
    query.argtypes = [c_void_p, DWORD, LONG, POINTER(c_void_p), POINTER(DWORD)]
    query.restype = BOOL
    free = wts.WTSFreeMemory
    free.argtypes = [c_void_p]
    free.restype = None

    def session_locked():
        buffer, size = c_void_p(), DWORD()
        if not query(None, 0xFFFFFFFF, 25, byref(buffer), byref(size)):
            return False
        try:
            if size.value < sizeof(SessionInfo):
                return False
            session = cast(buffer, POINTER(SessionInfo)).contents
            return session.level == 1 and (session.data.flags == 0 or session.data.state == 4)
        finally:
            free(buffer)

    return session_locked
