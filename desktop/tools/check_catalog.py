"""A minimal, entirely synthetic HWP 5 timetable for frozen-engine checks."""
from base64 import b64encode
import json
from struct import pack, pack_into
import subprocess
import tempfile
from threading import Timer


def timetable(heading="2026학년도 2학기 수업시간표"):
    # Compound File Binary v3: one FAT, one directory, two regular streams.
    # Both streams are exactly 4 KiB, so neither needs a mini-sector chain.
    end, free, allocation = 0xfffffffe, 0xffffffff, 0xfffffffd
    header = bytearray(512)
    header[:8] = bytes.fromhex("d0cf11e0a1b11ae1")
    pack_into("<HHHHH", header, 24, 0x3e, 3, 0xfffe, 9, 6)
    pack_into("<9I", header, 40, 0, 1, 1, 0, 4096, end, 0, end, 0)
    pack_into("<109I", header, 76, 0, *([free]*108))
    fat = pack("<128I", allocation, end, *range(3, 10), end, *range(11, 18), end, *([free]*110))

    def entry(name, kind, child=free, first=end, right=free):
        buf = bytearray(128)
        raw = (name+"\0").encode("utf-16-le")
        buf[:len(raw)] = raw
        pack_into("<HBBIII", buf, 64, len(raw), kind, 1, free, right, child)
        pack_into("<IQ", buf, 116, first, 4096 if kind == 2 else 0)
        return buf

    directory = (entry("Root Entry", 5, 1) + entry("BodyText", 1, 2, right=3)
                 + entry("Section0", 2, first=10) + entry("FileHeader", 2, first=2))
    fileinfo = b"HWP Document File".ljust(35, b"\0") + b"\5"
    fileinfo = fileinfo.ljust(4096, b"\0")

    def record(tag, depth, data):
        return pack("<I", tag | (depth << 10) | (len(data) << 20)) + data

    rows = [["과목번호", "분반", "과목명", "학점", "강의 시간", "강의실"],
            ["T001", "01", "민담 연구", "3", "화2,3 목5", "A1, B2"]]
    section = record(67, 1, heading.encode("utf-16-le"))
    section += record(77, 2, pack("<IHH", 0, 2, 6))
    for r, row in enumerate(rows):
        for c, value in enumerate(row):
            section += record(72, 2, pack("<QHHHH", 0, c, r, 1, 1))
            section += record(67, 3, value.encode("utf-16-le"))
    section += record(66, 1, bytes(4096-len(section)-4))
    return bytes(header + fat + directory + fileinfo + section)


def check_catalog(exe):
    raw = timetable()
    with tempfile.TemporaryDirectory(prefix="calix-hwp-check-") as folder:
        with subprocess.Popen([str(exe), "--data-dir", folder], stdin=subprocess.PIPE,
                              stdout=subprocess.PIPE, encoding="utf-8", text=True,
                              creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)) as proc:
            def rpc(i, method, **params):
                proc.stdin.write(json.dumps(dict(id=i, method=method, params=params)) + "\n")
                proc.stdin.flush()
                for line in proc.stdout:
                    reply = json.loads(line)
                    if reply.get("id") == i:
                        assert "error" not in reply, (method, reply.get("error"))
                        return reply["result"]
                raise AssertionError("Packaged engine did not answer " + method)
            timeout = Timer(45, proc.kill)
            timeout.start()
            try:
                ctx = rpc(1, "bootstrap")["plannerContext"]
                course = rpc(2, "timetable.plan.catalog", context=ctx, upload="packaged_hwp_01",
                             offset=0, size=len(raw), document=b64encode(raw).decode("ascii"))
                assert course["format"] == "HWP" and course["sections"] == 1
                item, = course["candidates"]
                assert item["title"] == "민담 연구" and len(item["slots"]) == 2
                rpc(3, "quit")
                assert proc.wait(8) == 0
            finally:
                timeout.cancel()
                if proc.poll() is None:
                    proc.kill()
