"""Windows execution state is scoped to the engine thread."""

from pathlib import Path
import sys
from concurrent.futures import ThreadPoolExecutor

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "desktop"))
from engine_windows_session import TimerPower


def test_request_is_transition_only_and_restores_prior_state():
    calls = []
    power = TimerPower(lambda value: calls.append(value) or 0x80000001)
    power(False)
    power(True)
    power(True)
    power(False)
    power(False)
    assert calls == [0x80000003, 0x80000001]


def test_temporary_api_failure_can_be_retried():
    calls = []
    replies = iter([0, 0x80000000, 0, 0x80000003])
    power = TimerPower(lambda value: calls.append(value) or next(replies))
    for value in (True, True, False, False, False):
        power(value)
    assert calls == [0x80000003, 0x80000003, 0x80000000, 0x80000000]


@pytest.mark.skipif(sys.platform != "win32", reason="Windows execution state")
def test_windows_reports_both_flags_only_while_counting():
    # The return value is the calling thread's state BEFORE each probe.
    def observe():
        from ctypes import WinDLL
        from ctypes.wintypes import DWORD
        probe = WinDLL("kernel32").SetThreadExecutionState
        probe.argtypes = [DWORD]
        probe.restype = DWORD
        original = probe(0x80000000)
        assert original
        try:
            power = TimerPower()
            samples = []
            for active in (True, False, True, False):
                power(active)
                samples.append(probe(0x80000003 if active else 0x80000000))
            return samples
        finally:
            probe(original | 0x80000000)

    with ThreadPoolExecutor(1) as pool:
        samples = pool.submit(observe).result(timeout=10)
    print("Windows timer state", [hex(n) for n in samples])
    assert samples == [0x80000003, 0x80000000] * 2
