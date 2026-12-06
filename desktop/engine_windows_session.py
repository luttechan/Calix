"""Read the lock state of the Windows session hosting the engine."""

import sys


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
