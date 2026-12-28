"""Read timetable tables in memory. Only cells are returned, never the source.

Uses the public Hancom HWP 5.0 file format. No automation, shell, link
resolution or document rendering. The document is never written to disk.
"""
from __future__ import annotations

import base64
import csv
from io import BytesIO, StringIO
import re
import struct
import threading
from xml.etree import ElementTree
import zipfile
import zlib

import olefile


MAX_INPUT = 8 * 1024 * 1024
MAX_EXPANDED = 32 * 1024 * 1024
MAX_CELLS = 180_000
MAX_COURSES = 6000
INVALID = "시간표 파일을 읽지 못했습니다. 파일 형식과 손상 여부를 확인하세요."
LIMIT = "시간표가 너무 큽니다. 필요한 학과나 학기만 골라 주세요."
PROTECTED = "보호된 한글 문서입니다. 보호가 없는 시간표나 표 복사본을 사용하세요."
EMPTY = "과목명, 학점, 수업 시간 열이 있는 표를 찾지 못했습니다."
ABORTED = "파일 전송이 중단되었습니다. 시간표를 다시 선택하세요."


class CatalogError(ValueError):
    pass


def _check(ok, message=INVALID):
    if not ok:
        raise CatalogError(message)


def _clean(s):
    return " ".join(re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ufeff\u200b\u202a-\u202e\u2066-\u2069]", "", s).split())


def _para(raw):
    # PARA_TEXT uses UTF-16 code units. Inline/extended controls occupy eight
    # code units, including the ID and parameters; they are not Hangul text.
    _check(len(raw) % 2 == 0)
    text = raw.decode("utf-16-le", errors="replace")
    return _clean(re.sub(r"[\x01-\x09\x0b\x0c\x0e-\x17].{7}", " ", text, flags=re.S)
                  .replace("\x1e", " ").replace("\x1f", " ").replace("\x18", "-"))


def _record_stream(data):
    pos = 0
    while pos < len(data):
        header, = struct.unpack_from("<I", data, pos)
        pos += 4
        size = header >> 20
        if size == 0xfff:
            size, = struct.unpack_from("<I", data, pos)
            pos += 4
        _check(pos + size <= len(data))
        yield header & 1023, (header >> 10) & 1023, data[pos:pos+size]
        pos += size


class Tables:
    def __init__(self):
        self.output = []
        self.remaining = MAX_CELLS
        self.chars = 0

    def heading(self, name):
        if name and len(name) <= 200:
            self.remaining -= 1
            _check(self.remaining >= 0, LIMIT)
            self.output.append([[name]])

    def grid(self, h, w):
        _check(0 < h <= 15000 and 0 < w <= 128 and h*w <= self.remaining, LIMIT)
        self.remaining -= h*w
        table = [[""] * w for _ in range(h)]
        self.output.append(table)
        return table

    def fill(self, table, cell, words):
        x, y, width, height = cell
        _check(x >= 0 and y >= 0 and width > 0 and height > 0
               and x+width <= len(table[0]) and y+height <= len(table))
        size = width * height
        self.chars += size * (len(words) + 1)
        _check(self.chars < MAX_EXPANDED and len(words) <= 8000, LIMIT)
        for r in range(y, y+height):
            for c in range(x, x+width):
                # Multiple PARA_TEXT records in one cell are not new rows.
                before = table[r][c]
                value = before+" "+words if before else words
                _check(len(value) <= 8000, LIMIT)
                table[r][c] = value


def _hwp(raw):
    tables = Tables()
    # Bound the CFB geometry before the OLE library walks the directory.
    _check(len(raw) >= 512 and struct.unpack_from("<H", raw, 30)[0] in (9, 12))
    _check(struct.unpack_from("<H", raw, 32)[0] == 6)
    _check(max(struct.unpack_from("<I", raw, offset)[0] for offset in (44, 64, 72)) <= len(raw)//512)
    remaining = MAX_EXPANDED
    count = 0
    with olefile.OleFileIO(BytesIO(raw), raise_defects=olefile.DEFECT_INCORRECT) as ole:
        header = ole.openstream("FileHeader").read(40)
        _check(len(header) == 40 and header.startswith(b"HWP Document File") and header[35] == 5)
        flags, = struct.unpack_from("<I", header, 36)
        _check(not flags & (2 | 4 | 16 | 256), PROTECTED)
        parts = [d for d in ole.listdir() if len(d) == 2 and d[0] == "BodyText"
                 and re.fullmatch(r"Section[0-9]{1,5}", d[1])]
        _check(1 <= len(parts) <= 256)
        for part in sorted(parts, key=lambda p: int(p[1][7:])):
            section = ole.openstream(part).read(MAX_INPUT+1)
            _check(len(section) <= MAX_INPUT, LIMIT)
            if flags & 1:
                codec = zlib.decompressobj(-15)
                section = codec.decompress(section, remaining + 1)
                _check(len(section) <= remaining, LIMIT)
                _check(codec.eof)
            remaining -= len(section)
            _check(remaining >= 0, LIMIT)
            table = address = None
            level = -1
            for tag, depth, blob in _record_stream(section):
                count += 1
                _check(count <= 800_000, LIMIT)
                if depth < level:
                    table = address = None
                    level = -1
                if tag == 77 and table is None:  # HWPTAG_TABLE
                    h, w = struct.unpack_from("<HH", blob, 4)
                    table = tables.grid(h, w)
                    level = depth
                elif tag == 72 and depth == level and table is not None:
                    address = struct.unpack_from("<HHHH", blob, 8)
                elif tag == 67:
                    if depth == 1 and table is None:
                        tables.heading(_para(blob))
                    elif address is not None and table is not None and depth == level+1:
                        words = _para(blob)
                        if words:
                            tables.fill(table, address, words)
    return tables.output


def _hwpx(raw):
    tables = Tables()
    with zipfile.ZipFile(BytesIO(raw)) as archive:
        parts = [i for i in archive.infolist() if re.fullmatch(r"Contents/section[0-9]{1,5}\.xml", i.filename)]
        _check(1 <= len(parts) <= 256 and len({i.filename for i in parts}) == len(parts))
        _check(sum(i.file_size for i in parts) <= MAX_EXPANDED, LIMIT)
        def local(n):
            return n.tag.rsplit("}", 1)[-1]
        def contents(n):
            return _clean(" ".join(v.text for v in n.iter() if local(v) == "t" and v.text))
        for info in sorted(parts, key=lambda i: int(i.filename[16:-4])):
            _check(not info.flag_bits & 1, PROTECTED)
            payload = archive.read(info)
            _check(b"\0" not in payload and b"<!DOCTYPE" not in payload and b"<!ENTITY" not in payload)
            # Parse a UTF-8 string to prevent alternate encodings from hiding declarations.
            root = ElementTree.fromstring(payload.decode("utf-8-sig"))
            _check(len(root) < 100_000, LIMIT)
            for p in root:
                headers = True
                for table in p.iter():
                    if local(table) != "tbl":
                        continue
                    headers = False
                    grid = tables.grid(int(table.get("rowCnt")), int(table.get("colCnt")))
                    for tr in table:
                        if local(tr) != "tr":
                            continue
                        for tc in tr:
                            if local(tc) != "tc":
                                continue
                            addr = next(c for c in tc if local(c) == "cellAddr")
                            span = next((c for c in tc if local(c) == "cellSpan"), None)
                            xs, ys = (int(span.get("colSpan")), int(span.get("rowSpan"))) if span is not None else (1, 1)
                            tables.fill(grid, (int(addr.get("colAddr")), int(addr.get("rowAddr")), xs, ys), contents(tc))
                if headers:
                    tables.heading(contents(p))
    return tables.output


def _pasted(raw):
    for codec in ("utf-8-sig", "cp949") if not raw.startswith(b"\xff\xfe") else ("utf-16",):
        try:
            text = raw.decode(codec)
            break
        except UnicodeDecodeError:
            continue
    else:
        raise CatalogError(INVALID)
    _check("\x00" not in text)
    rows = []
    remaining = MAX_CELLS
    for row in csv.reader(StringIO(text), delimiter="\t" if "\t" in text else ","):
        if row:
            remaining -= len(row)
            _check(remaining >= 0 and len(row) <= 128, LIMIT)
            rows.append([_clean(s) for s in row])
    return [rows] if rows else []

# 부산외국어대학교 수업 교시. A lower-case a/b suffix is not an
# unqualified period. Preserve it for review instead of guessing a split.
PERIODS = [(9*60 + 60*i, 9*60 + 60*i + 50) for i in range(9)] + [
    (18*60 + i*50, 18*60 + i*50 + 45) for i in range(5)]
DAYS = "월화수목금토일"
_DAY = re.compile(r"([월화수목금토일])(?:요일)?")
_ALIASES = {
    "area": "이수구분 이수영역 영역 이수종별",
    "grade": "학년 대상학년 권장학년",
    "code": "과목번호 학수번호 교과목코드 과목코드 교과목번호 강좌번호 학정번호",
    "section": "분반 분반번호 반 강좌분반 분반명 분반코드 강좌반",
    "title": "과목명 교과목명 강좌명 강의명 수업명 교과목명칭 전공과목명",
    "credit": "학점 학점수 신청학점",
    "time": "시간 수업시간 강의시간 요일교시 요일시간 강의요일교시 수업시간표 교시",
    "room": "강의실 수업장소 강의장소 강의실명 수업강의실 강의실호수 강의실번호",
    "professor": "교수명 교수 담당교수 담당교수명 교강사 담당교원 강사명 교원명 교수성명 담당교원명 담당강사",
    "note": "비고 수업정보 수강제한 유의사항 수업비고",
    "method": "교수법 수업형태 수업방식 강의유형",
    "department": "개설학과 개설학과명 개설학부 개설학부명 개설학부과 개설학과부 학과 학과명 학부 학부명 학부과 학과부 주관학과 개설전공 개설부서 전공",
    "weekday": "요일 수업요일 강의요일"
}
_COLUMNS = {item:key for key, options in _ALIASES.items() for item in options.split()}


def _clock(n):
    return f"{n//60:02d}:{n%60:02d}"


def class_slots(time, room):
    """A row can have several days, several rooms and gaps on the same day."""
    compact = re.sub(r"[ \t()교시]", "", time).replace("，", ",").replace("–", "-").replace("~", "-")
    marks = list(_DAY.finditer(compact))
    if not marks or marks[0].start():
        return []
    rooms = re.split(r"\s*[,;/]\s*", room)
    if len(rooms) not in (1, len(marks)):
        return []
    output = []
    for i, day in enumerate(marks):
        d = DAYS.index(day[1])
        text = compact[day.end():marks[i+1].start() if i+1 < len(marks) else None].strip(",;/")
        venue = rooms[min(i, len(rooms)-1)]
        absolute = re.fullmatch(r"([0-2]?\d):([0-5]\d)-([0-2]?\d):([0-5]\d)", text)
        spans = []
        if absolute:
            h, m, hh, mm = map(int, absolute.groups())
            start, end = h*60+m, hh*60+mm
            if not 0 <= start < end < 1440:
                return []
            spans.append((start, end))
        else:
            periods = []
            for piece in text.split(","):
                match = re.fullmatch(r"(\d{1,2})(?:-(\d{1,2}))?", piece)
                if not match:
                    return []
                a, b = int(match[1]), int(match[2] or match[1])
                if not 1 <= a <= b <= len(PERIODS):
                    return []
                periods.extend(range(a, b+1))
            if len(set(periods)) != len(periods):
                return []
            previous = -1
            for n in sorted(periods):
                start, end = PERIODS[n-1]
                if n == previous+1:
                    spans[-1] = (spans[-1][0], end)
                else:
                    spans.append((start, end))
                previous = n
        for start, end in spans:
            if any(s["day"] == d and s["start"] < _clock(end) and _clock(start) < s["end"] for s in output):
                return []
            output.append(dict(day=d, start=_clock(start), end=_clock(end), room=venue))
    return output if len(output) <= 14 else []


# Read terms from timetable headings only. "2027-12-01" and course codes
# like "M2027-1A" are dates and identifiers, not semester selections.
_TERM = re.compile(
    r"(?<![0-9A-Za-z])(?P<year>(?:19|20|21)\d\d|2200)\s*"
    r"(?:(?:학년도?|년도?)?\s*제?\s*(?P<regular>[12])\s*학기"
    r"|(?:학년도?|년도?)?\s*(?P<season>여름|하계|겨울|동계)\s*(?:계절\s*학기|계절\s*수업|학기)"
    r"|[-/]\s*(?P<short>[12])(?=\s|학기|수업|강의|시간표|[)\]_]|\Z)(?!\s*[-/.]\s*\d))"
)


def _term_name(match):
    season = match["season"]
    if season:
        part = ("여름" if season in ("여름", "하계") else "겨울") + " 계절학기"
    else:
        part = (match["regular"] or match["short"]) + "학기"
    return match["year"] + "학년도 " + part


def _catalog(tables, fmt):
    term = heading = ""
    options, by_id = {}, {}
    skipped = matched = 0
    for table in tables:
        names = {}
        for row in table:
            if not any(row):
                continue
            if not names or len(row) == 1 or any(cell in ("학점", "학점수", "신청학점") for cell in row):
                if len(row) == 1 or sum(bool(x) for x in row) == 1:
                    value = next(s for s in row if s)
                    semesters = {_term_name(m) for m in _TERM.finditer(value)}
                    if semesters:
                        _check(len(semesters) == 1 and (not term or term in semesters),
                               "학기가 여러 개입니다. 한 학기의 표만 선택하세요.")
                        term = next(iter(semesters))
                    elif len(value) <= 90:
                        heading = value
                    continue
                headers = [re.sub(r"[\s/()ㆍ·]", "", s) for s in row]
                cols = {_COLUMNS.get(label): i for i, label in enumerate(headers)}
                if {"title", "time", "credit"} <= set(cols):
                    # A broad '전공' column may follow the actual offering department.
                    for key in _ALIASES["department"].split():
                        if key in headers:
                            cols["department"] = headers.index(key)
                            break
                    names = cols
                    continue
                if not names:
                    continue

            def col(key):
                n = names.get(key)
                return row[n].strip() if n is not None and n < len(row) else ""

            title, code, group = col("title"), col("code"), col("section")
            raw = col("credit").removesuffix("학점").strip()
            time = (col("weekday") + col("time")) if col("time") and not _DAY.match(col("time")) else col("time")
            room, teacher = col("room"), col("professor")
            area, dept, grade = col("area"), col("department") or heading, col("grade")
            note, method = col("note"), col("method")
            if (not title or not re.fullmatch(r"\d{1,2}(?:\.\d{1,2})?", raw)
                    or float(raw) > 30 or len(code) > 48 or len(group) > 18 or
                    len(title) > 120 or len(teacher) > 120 or len(time) > 160 or len(room) > 100
                    or max(map(len, (area, dept, grade, method))) > 120 or len(note) > 400):
                skipped += 1
                continue
            matched += 1
            _check(matched <= MAX_COURSES, LIMIT)
            points = float(raw)
            slots = class_slots(time, room)
            online = not time and re.search("온라인강좌|비동기|녹화강의", (note+method).replace(" ", ""))
            mode = "class" if slots else "online" if online and "실시간" not in note+method else "pending"
            identifier = (code or title, group)
            signature = (identifier, title, points, time, room, mode)
            if signature not in options:
                entry = dict(title=title, code=code, section=group, professor="", credits=points,
                             mode=mode, slots=slots, time=time, room=room, areas=[], departments=[],
                             grade=grade, notes=[], conflict=False, teachers=[], views=[])
                options[signature] = entry
                if identifier in by_id:
                    by_id[identifier]["conflict"] = entry["conflict"] = True
                by_id[identifier] = entry
            item = options[signature]
            view = dict(department=dept, area=area, note=note, method=method)
            for target, new in (("areas", area), ("departments", dept), ("teachers", teacher),
                                ("notes", note), ("notes", method), ("views", view)):
                if new and new not in item[target]:
                    item[target].append(new)
                    _check(len(item[target]) < 60, LIMIT)
    _check(options, EMPTY)
    for item in options.values():
        teachers = item.pop("teachers")
        item["professor"] = ", ".join(teachers)
        _check(len(item["professor"]) <= 120, LIMIT)
    return dict(format=fmt, term=term, candidates=list(options.values()), sections=len(by_id),
                matched=matched, skipped=skipped)


def extract(raw):
    _check(0 < len(raw) <= MAX_INPUT, LIMIT)
    try:
        if raw.startswith(olefile.MAGIC):
            return _catalog(_hwp(raw), "HWP")
        if raw.startswith(b"PK"):
            return _catalog(_hwpx(raw), "HWPX")
        return _catalog(_pasted(raw), "TEXT")
    except CatalogError:
        raise
    except Exception:
        # Never expose document contents or OLE member names in diagnostics.
        raise CatalogError(INVALID) from None


class CatalogRead:
    """One active read per local engine. Keep every IPC line below 2 MiB."""

    def __init__(self):
        self.lock = threading.RLock()
        self.buffer = bytearray()
        self.token = None
        self.deadline = None

    def clear(self, timer=None):
        with self.lock:
            if timer is not None and self.deadline is not timer:
                return
            if self.deadline is not None:
                self.deadline.cancel()
            self.buffer.clear()
            self.deadline = self.token = None

    def read(self, context, p):
        token = p.get("upload")
        _check(isinstance(token, str) and re.fullmatch("[a-zA-Z0-9_-]{12,64}", token), ABORTED)
        key = (context, token)
        with self.lock:
            if p.get("cancel") is True:
                if key == self.token:
                    self.clear()
                return None
            offset, size = p.get("offset"), p.get("size")
            _check(type(offset) is int and type(size) is int and 0 < size <= MAX_INPUT, LIMIT)
            if offset == 0:
                self.clear()
                self.token = key
            _check(self.token == key, ABORTED)
            try:
                _check(len(self.buffer) == offset, ABORTED)
                data = p.get("document")
                _check(isinstance(data, str) and 0 < len(data) <= 1024*1024, LIMIT)
                try:
                    chunk = base64.b64decode(data, validate=True)
                except (TypeError, ValueError):
                    raise CatalogError(ABORTED) from None
                self.buffer.extend(chunk)
                _check(offset < len(self.buffer) <= size, ABORTED)
                if len(self.buffer) < size:
                    if self.deadline is None:
                        timer = threading.Timer(90, lambda: self.clear(timer))
                        timer.daemon = True
                        self.deadline = timer
                        timer.start()
                    return None
                raw = bytes(self.buffer)
                self.clear()
            except Exception:
                self.clear()
                raise
        return extract(raw)
