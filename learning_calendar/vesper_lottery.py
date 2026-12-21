"""Per-action local draw stream shared with Vesper's offline preview.
Ordinary desktop actions continue to draw from the OS random source.
"""
from contextlib import contextmanager
from contextvars import ContextVar
from hashlib import sha256
from secrets import randbelow as system_draw

_stream = ContextVar("vesper_draw", default=None)


def randbelow(bound):
    stream = _stream.get()
    return system_draw(bound) if stream is None else stream(bound)


def tickets(generator, count, chance):
    if _stream.get() is None:
        return generator.binomialvariate(count, chance / 100)
    if not 1 <= count <= 10000:
        raise ValueError("한 번에 10,000개까지 열 수 있습니다.")
    return sum(randbelow(100) < chance for _ in range(count))


@contextmanager
def rolls(seed):
    serial = 0

    def draw(bound):
        nonlocal serial
        if not 1 <= bound <= 2**32:
            raise ValueError("추첨 범위를 확인하세요.")
        limit = (2**32 // bound) * bound
        while True:
            word = sha256(f"{seed}:{serial}".encode("ascii")).digest()
            serial += 1
            value = int.from_bytes(word[:4], "big")
            if value < limit:
                return value % bound

    token = _stream.set(draw)
    try:
        yield
    finally:
        _stream.reset(token)
