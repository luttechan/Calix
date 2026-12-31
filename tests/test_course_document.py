"""Local fixtures only. No dependency on student information or a Hancom install."""
from base64 import b64encode
from io import BytesIO
from struct import pack
from zipfile import ZIP_DEFLATED, ZipFile
import zlib

import pytest

from learning_calendar import course_document as doc


TITLE = "2026학년도 2학기 수업시간표"
COLUMNS = ["과목번호", "분반", "과목명", "학점", "강의 시간", "강의실", "비고"]
ROW = ["T001", "01", "민담 연구", "3", "화2,3 목5", "A1, B2", ""]


def test_packaged_fixture_uses_real_ole_reader():
    from desktop.tools.check_catalog import timetable
    data = doc.extract(timetable())
    assert data["term"] == "2026학년도 2학기"
    assert data["format"] == "HWP" and data["matched"] == data["sections"] == 1
    assert data["candidates"][0]["title"] == "민담 연구"
    assert [s["day"] for s in data["candidates"][0]["slots"]] == [1, 3]


def pasted(*rows):
    return "\n".join("\t".join(r) for r in [[TITLE], COLUMNS, *rows]).encode()


@pytest.mark.parametrize("raw", [
    pasted(ROW), pasted(ROW).decode().encode("cp949"), pasted(ROW).decode().encode("utf-16"),
    (",".join(COLUMNS)+"\n"+'T001,01,민담 연구,3,"화2,3 목5","A1, B2",').encode(),
])
def test_multiple_days_and_rooms_in_text(raw):
    item, = doc.extract(raw)["candidates"]
    assert item["code"] == "T001" and item["mode"] == "class"
    assert item["slots"] == [
        dict(day=1, start="10:00", end="11:50", room="A1"),
        dict(day=3, start="13:00", end="13:50", room="B2"),
    ]


def test_manual_and_online_review():
    rows = [ROW, ROW, [*ROW[:4], "금2", "A1", ""],
            ["T002", "01", "해양사", "2", "", "", "비동기"],
            ["T003", "01", "동화론", "1", "", "", "실시간 온라인강좌"],
            ["T004", "02", "시 읽기", "1", "월4a", "", ""],
            ["T005", "01", "독서", "", "", "", ""]]
    result = doc.extract(pasted(*rows))
    assert result["sections"] == 4 and result["matched"] == 6
    assert result["skipped"] == 1 and result["term"] == "2026학년도 2학기"
    a, b, c, d, e = result["candidates"]
    assert a["conflict"] and b["conflict"] and not e["conflict"]
    assert [r["mode"] for r in (c, d, e)] == ["online", "pending", "pending"]


@pytest.mark.parametrize(("heading", "term"), [
    ("2016학년도 1학기 수업시간표", "2016학년도 1학기"),
    ("2025학년도 제 2 학기", "2025학년도 2학기"),
    ("2027-1 수업시간표", "2027학년도 1학기"),
    ("2029/2학기", "2029학년도 2학기"),
    ("2030년 여름 계절학기", "2030학년도 여름 계절학기"),
    ("2028학년도 동계 계절수업", "2028학년도 겨울 계절학기"),
    ("2025학년도 하계학기", "2025학년도 여름 계절학기"),
    ("2200학년도 겨울계절학기", "2200학년도 겨울 계절학기"),
    ("수정일 2027-12-02", ""),
    ("최종 2027-1-15", ""),
    ("M2027-1A", ""),
    ("시간표", ""),
])
def test_document_semester_headings(heading, term):
    from desktop.tools.check_catalog import timetable
    data = doc.extract(timetable(heading))
    assert data["term"] == term
    assert data["candidates"][0]["slots"][1]["room"] == "B2"


@pytest.mark.parametrize("department", ["개설 학부(과)", "학과명", "학과(부)", "개설학과명"])
def test_lecture_and_department_header_aliases(department):
    headers = [department, "전공", "강의명", "학점수", "강의시간", "분반코드", "강의실번호", "담당교원명"]
    body = ["언어학과", "전공 심화", "발음 교육", "1.5", "화3", "04", "R23", "김가람"]
    data = doc.extract(("\t".join(headers) + "\n" + "\t".join(body)).encode())
    row, = data["candidates"]
    assert row["departments"] == ["언어학과"]
    assert row["title"] == "발음 교육" and row["credits"] == 1.5
    assert (row["section"], row["room"], row["professor"]) == ("04", "R23", "김가람")


def test_reject_mixed_semesters_instead_of_merging_into_last_one():
    raw = pasted(ROW) + b"\n" + pasted(ROW).replace(b"2026", b"2027")
    with pytest.raises(doc.CatalogError, match="학기"):
        doc.extract(raw)


def test_day_night_and_nonconsecutive_slots():
    assert doc.class_slots("월1,3 토10~11 일21:15-22:30", "") == [
        dict(day=0, start="09:00", end="09:50", room=""),
        dict(day=0, start="11:00", end="11:50", room=""),
        dict(day=5, start="18:00", end="19:35", room=""),
        dict(day=6, start="21:15", end="22:30", room="")]
    for s in ("월2,2", "토13,15", "화9:30-08:30", "목4b", "수3수3", "금123", "월1/2", "월0"):
        assert doc.class_slots(s, "") == []
    assert doc.class_slots("금3,4", "A1, A2") == []


def _record(tag, level, value):
    return pack("<I", tag | (level << 10) | len(value) << 20) + value


def ole_fixture(monkeypatch, flags):
    raw = bytearray(512)
    raw[:8] = doc.olefile.MAGIC
    raw[30:34] = pack("<HH", 9, 6)
    rows = [COLUMNS, ROW]
    series = [_record(67, 1, TITLE.encode("utf-16-le")),
              _record(77, 2, pack("<IHH", 0, len(rows), len(COLUMNS)))]
    for r, row in enumerate(rows):
        for c, val in enumerate(row):
            series.append(_record(72, 2, pack("<QHHHH", 0, c, r, 1, 1)))
            series.append(_record(67, 3, val.encode("utf-16-le")))
    section = b"".join(series)
    if flags & 1:
        section = zlib.compress(section)[2:-4]

    class Document:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        def listdir(self):
            return [["Scripts", "DefaultJScript"], ["BodyText", "Section0"]]

        def get_size(self, name):
            return 40 if name == "FileHeader" else len(section)

        def openstream(self, name):
            if name == "FileHeader":
                return BytesIO(b"HWP Document File".ljust(35, b"\0")+pack("<BI", 5, flags))
            assert name == ["BodyText", "Section0"]
            return BytesIO(section)

    monkeypatch.setattr(doc.olefile, "OleFileIO", Document)
    return bytes(raw)


@pytest.mark.parametrize("flag", [0, 1])
def test_hwp_body_only(monkeypatch, flag):
    info = doc.extract(ole_fixture(monkeypatch, flag))
    assert info == {**doc.extract(pasted(ROW)), "format": "HWP"}


@pytest.mark.parametrize("flag", [2, 4, 16, 256])
def test_protected_document(monkeypatch, flag):
    with pytest.raises(doc.CatalogError, match="보호"):
        doc.extract(ole_fixture(monkeypatch, flag))


def hwpx(payload):
    stream = BytesIO()
    with ZipFile(stream, "w", compression=ZIP_DEFLATED) as zipped:
        zipped.writestr("Contents/section0.xml", payload)
        zipped.writestr("Contents/application.js", "not a document part")
    return stream.getvalue()


def test_hwpx_merged_cells():
    cells = []
    for r, row in enumerate([COLUMNS, ROW, ["T002", "01", "다도", "3", "화3", "A3", ""]]):
        data = []
        for c, value in enumerate(row):
            span = '<hp:cellSpan rowSpan="2" colSpan="1"/>' if r == 1 and c == 3 else ""
            if r == 2 and c == 3:
                continue
            data.append(f'<hp:tc><hp:cellAddr rowAddr="{r}" colAddr="{c}"/>{span}'
                        f'<hp:p><hp:t>{value}</hp:t></hp:p></hp:tc>')
        cells.append("<hp:tr>"+"".join(data)+"</hp:tr>")
    payload = f'<s xmlns:hp="coursetest"><hp:p><hp:t>{TITLE}</hp:t></hp:p><hp:p>'
    data = hwpx(payload+'<hp:tbl rowCnt="3" colCnt="7">'+"".join(cells)+'</hp:tbl></hp:p></s>')
    result = doc.extract(data)
    assert result["term"] == "2026학년도 2학기" and result["format"] == "HWPX"
    assert [p["credits"] for p in result["candidates"]] == [3, 3]


def test_incomplete_documents_and_sizing():
    for payload in (b"", b"PK", doc.olefile.MAGIC, hwpx("<!DOCTYPE s><s/>"),
                    hwpx('<s><p><tbl rowCnt="20000" colCnt="50"/></p></s>'),
                    b"Not a timetable"):
        with pytest.raises(doc.CatalogError):
            doc.extract(payload)


def test_chunks_bound_to_open_context_and_cleared():
    read = doc.CatalogRead()
    raw = pasted(ROW)
    def part(n, data):
        return dict(offset=n, size=len(raw), upload="0123456789abcd", document=b64encode(data).decode())

    assert read.read("A", part(0, raw[:50])) is None
    with pytest.raises(doc.CatalogError):
        read.read("B", part(50, raw[50:]))
    assert read.read("A", part(50, raw[50:]))["sections"] == 1
    assert not read.buffer and read.deadline is None
    read.read("B", part(0, raw[:50]))
    read.read("B", {**part(0, b""), "cancel": True})
    assert not read.buffer and read.deadline is None
    with pytest.raises(doc.CatalogError):
        read.read("B", part(50, raw[50:]))
    with pytest.raises(doc.CatalogError):
        read.read("A", {**part(0, b""), "document": "**"})
    assert read.token is None

def large_hwp(n=9):
    """Valid CFB v4 with a large unrelated stream before the course table."""
    from desktop.tools.check_catalog import timetable
    from struct import pack_into
    small = timetable()
    end, free, fat = 0xfffffffe, 0xffffffff, 0xfffffffd
    sector = 4096
    pages = n * 256
    fats = (pages + 3 + 1022) // 1023
    header = bytearray(sector)
    header[:8] = small[:8]
    pack_into("<5H", header, 24, 0x3e, 4, 0xfffe, 12, 6)
    pack_into("<9I", header, 40, 1, fats, fats, 0, sector, end, 0, end, 0)
    pack_into("<109I", header, 76, *range(fats), *([free]*(109-fats)))
    ids = [fat]*fats + [end, end] + list(range(fats+3, fats+2+pages)) + [end, end]
    allocation = pack("<%dI" % len(ids), *ids).ljust(fats*sector, b"\xff")

    def entry(name, kind, start=end, length=0, left=free, right=free, child=free):
        b = bytearray(128)
        label = (name+"\0").encode("utf-16-le")
        b[:len(label)] = label
        pack_into("<HBBIII", b, 64, len(label), kind, 1, left, right, child)
        pack_into("<IQ", b, 116, start, length)
        return b

    directory = (entry("Root Entry", 5, child=1) +
                 entry("BodyText", 1, child=4, left=2, right=3) +
                 entry("BinData", 1, child=5) +
                 entry("FileHeader", 2, fats+1, sector) +
                 entry("Section0", 2, fats+2+pages, sector) +
                 entry("BIN0001.bin", 2, fats+2, pages*sector))
    return b"".join([header, allocation, directory.ljust(sector,b"\0"), small[-8192:-4096],
                     bytes(pages*sector), small[-4096:]])


def large_hwpx(n=9):
    cells = []
    for r, row in enumerate([COLUMNS, ROW]):
        cells.append("<tr>"+''.join(
            f'<tc><cellAddr rowAddr="{r}" colAddr="{c}"/><p><t>{v}</t></p></tc>'
            for c, v in enumerate(row))+"</tr>")
    body = f'<s><p><t>{TITLE}</t></p><p><tbl rowCnt="2" colCnt="7">'+"".join(cells)+'</tbl></p></s>'
    stream = BytesIO()
    with ZipFile(stream, "w") as archive:
        archive.writestr("BinData/asset.bin", bytes(n*1024*1024))
        archive.writestr("Contents/section0.xml", body)
    return stream.getvalue()


def _fragment(raw, offset=0, **changes):
    req = dict(upload="local_timetable", seekable=True, offset=offset, size=len(raw),
               document=b64encode(raw[offset:offset+doc.WINDOW]).decode("ascii"))
    return {**req, **changes}


def _drive(raw):
    lookup = doc.CatalogRead()
    pos = 0
    calls = []
    for i in range(80):
        calls.append(pos)
        reply = lookup.read("test", _fragment(raw, pos))
        if "nextOffset" not in reply:
            assert lookup.stream is lookup.token is None and not lookup.buffer
            return calls, reply
        pos = reply["nextOffset"]
        assert pos and pos % doc.WINDOW == 0 and pos < len(raw)
    pytest.fail("Timetable parser requested too many windows")


@pytest.mark.parametrize(("make", "kind"), [(large_hwp, "HWP"), (large_hwpx, "HWPX")])
def test_heavy_documents_skip_embedded_files(make, kind):
    raw = make()
    assert len(raw) > 8*1024*1024
    calls, result = _drive(raw)
    assert len(calls) <= 3
    assert result == doc.extract(raw)
    assert result["format"] == kind and result["term"] == TITLE.split(" 수")[0]
    assert result["sections"] == 1 and result["candidates"][0]["credits"] == 3
    assert len(result["candidates"][0]["slots"]) == 2


def test_streamed_text_passes_old_limit_and_respects_character_boundaries():
    # Ignored preamble crosses many windows, including split UTF-8 characters.
    raw = ("수업 안내"*500+"\n").encode()*1550 + pasted(ROW)
    assert len(raw) > 8*1024*1024
    calls, result = _drive(raw)
    assert calls == list(range(0, len(raw), doc.WINDOW))
    assert result == doc.extract(pasted(ROW))


def test_ranged_read_rejects_wrong_offset_size_context_and_cancels():
    doc1 = large_hwpx(2)
    reader = doc.CatalogRead()
    offset = reader.read("A", _fragment(doc1))["nextOffset"]
    with pytest.raises(doc.CatalogError):
        reader.read("B", _fragment(doc1, offset))
    with pytest.raises(doc.CatalogError):
        reader.read("A", _fragment(doc1, offset, size=len(doc1)+1))
    assert reader.token is reader.stream is None
    reader.read("A", _fragment(doc1))
    with pytest.raises(doc.CatalogError):
        reader.read("A", _fragment(doc1, 123))
    assert reader.token is reader.stream is None
    reader.read("A", _fragment(doc1))
    worker = reader.stream.worker
    reader.read("A", {"upload": "local_timetable", "cancel": True})
    worker.join(2)
    assert not worker.is_alive() and reader.token is reader.stream is None
    assert reader.read("A", _fragment(pasted(ROW)))["sections"] == 1


def test_hwpx_declared_entities_split_at_block_boundary_are_rejected():
    boundary = " " * (65536 - len("<!DOC"))
    with pytest.raises(doc.CatalogError, match="형식"):
        doc.extract(hwpx(boundary+'<!DOCTYPE s [<!ENTITY example "hello">]><s>&example;</s>'))
