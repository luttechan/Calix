"""Read timetable tables in memory. Only cells are returned, never the source.

Uses the public Hancom HWP 5.0 file format. No automation, shell, link
resolution or document rendering. The document is never written to disk.
"""
from __future__ import annotations

import base64
import csv
from collections import OrderedDict
import codecs
from io import BufferedIOBase, BytesIO, TextIOWrapper
from itertools import chain
import queue
import re
import struct
import threading
from xml.etree import ElementTree
import zipfile
import zlib

import olefile


WINDOW = 512 * 1024
IDLE_SECONDS = 90
MAX_BUFFERED = 128 * 1024 * 1024  # Only for legacy sequential uploads.
MAX_EXPANDED = 128 * 1024 * 1024  # Text sections, excluding embedded images.
MAX_CELL_TEXT = 32 * 1024 * 1024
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
        _check(self.chars < MAX_CELL_TEXT and len(words) <= 8000, LIMIT)
        for r in range(y, y+height):
            for c in range(x, x+width):
                # Multiple PARA_TEXT records in one cell are not new rows.
                before = table[r][c]
                value = before+" "+words if before else words
                _check(len(value) <= 8000, LIMIT)
                table[r][c] = value


def _hwp(source, size):
    raw = source.read(512)
    source.seek(0)
    tables = Tables()
    # Bound the CFB geometry before the OLE library walks the directory.
    _check(len(raw) >= 512 and struct.unpack_from("<H", raw, 30)[0] in (9, 12))
    _check(struct.unpack_from("<H", raw, 32)[0] == 6)
    _check(max(struct.unpack_from("<I", raw, offset)[0] for offset in (44, 64, 72)) <= min(size//512, 65536))
    remaining = MAX_EXPANDED
    count = 0
    with olefile.OleFileIO(source, raise_defects=olefile.DEFECT_INCORRECT) as ole:
        _check(ole.get_size("FileHeader") <= 65536, LIMIT)
        header = ole.openstream("FileHeader").read(40)
        _check(len(header) == 40 and header.startswith(b"HWP Document File") and header[35] == 5)
        flags, = struct.unpack_from("<I", header, 36)
        _check(not flags & (2 | 4 | 16 | 256), PROTECTED)
        parts = [d for d in ole.listdir() if len(d) == 2 and d[0] == "BodyText"
                 and re.fullmatch(r"Section[0-9]{1,5}", d[1])]
        _check(1 <= len(parts) <= 256)
        for part in sorted(parts, key=lambda p: int(p[1][7:])):
            _check(ole.get_size(part) <= MAX_EXPANDED, LIMIT)
            section = ole.openstream(part).read()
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


def _hwpx(source):
    tables = Tables()
    with zipfile.ZipFile(source) as archive:
        parts = [i for i in archive.infolist() if re.fullmatch(r"Contents/section[0-9]{1,5}\.xml", i.filename)]
        _check(1 <= len(parts) <= 256 and len({i.filename for i in parts}) == len(parts))
        _check(sum(i.file_size for i in parts) <= MAX_EXPANDED, LIMIT)
        for info in sorted(parts, key=lambda i: int(i.filename[16:-4])):
            _check(not info.flag_bits & 1, PROTECTED)
            with archive.open(info) as section:
                _read_section(section, tables)
    return tables.output


def _read_section(section, tables):
    """Discard completed XML cells and rows while keeping merged cells."""
    def local(n):
        return n.tag.rsplit("}", 1)[-1]

    def contents(n):
        return _clean(" ".join(v.text for v in n.iter() if local(v) == "t" and v.text))

    def feed():
        # Scan UTF-8 before handing it to the parser, including declarations
        # split across two blocks. No external entities or alternate encodings.
        parser = ElementTree.XMLPullParser(events=("start", "end"))
        decoder = codecs.getincrementaldecoder("utf-8-sig")()
        tail = ""
        while True:
            block = section.read(65536)
            text = decoder.decode(block, final=not block)
            sample = tail + text
            _check("\0" not in sample and "<!DOCTYPE" not in sample and "<!ENTITY" not in sample)
            tail = sample[-9:]
            parser.feed(text)
            yield from parser.read_events()
            if not block:
                break
        parser.close()

    stack, grids = [], []
    heading = False
    count = 0
    for event, elem in feed():
        tag = local(elem)
        if event == "start":
            stack.append(tag)
            count += 1
            _check(len(stack) <= 256 and count <= 4_000_000, LIMIT)
            if len(stack) == 2:
                heading = True
            if tag == "tbl":
                heading = False
                grid = tables.grid(int(elem.get("rowCnt")), int(elem.get("colCnt")))
                grids.append((len(stack), grid))
            continue
        if grids:
            depth, table = grids[-1]
            if tag == "tc" and len(stack) == depth+2 and stack[-2] == "tr":
                addr = next(c for c in elem if local(c) == "cellAddr")
                span = next((c for c in elem if local(c) == "cellSpan"), None)
                xs, ys = (int(span.get("colSpan")), int(span.get("rowSpan"))) if span is not None else (1, 1)
                tables.fill(table, (int(addr.get("colAddr")), int(addr.get("rowAddr")), xs, ys), contents(elem))
                elem.clear()
            elif tag == "tr" and len(stack) == depth+1:
                elem.clear()
            elif tag == "tbl":
                grids.pop()
                elem.clear()
        if len(stack) == 2:
            if heading:
                tables.heading(contents(elem))
            elem.clear()
        stack.pop()


def _pasted(source):
    # Decode each line once, including quoted CSV records spanning lines.
    source.seek(0)
    utf16 = source.read(2) in (b"\xff\xfe", b"\xfe\xff")
    for codec in ("utf-16",) if utf16 else ("utf-8-sig", "cp949"):
        source.seek(0)
        stream = TextIOWrapper(source, encoding=codec, newline="")
        try:
            rows = []
            remaining = MAX_CELLS
            chars = 0
            for row in _text_rows(stream):
                if row:
                    remaining -= len(row)
                    _check(remaining >= 0 and len(row) <= 128, LIMIT)
                    cleaned = [_clean(s) for s in row]
                    chars += sum(map(len, cleaned))
                    _check(chars <= MAX_CELL_TEXT, LIMIT)
                    rows.append(cleaned)
            return [rows] if rows else []
        except UnicodeDecodeError:
            continue
        finally:
            stream.detach()
    raise CatalogError(INVALID)


def _text_rows(stream):
    # An announcement can span many windows before the first table. Detect
    # the delimiter on a multi-column line without rereading the preamble.
    lines = _lines(stream)
    for line in lines:
        if "\t" in line or line.count(",") >= 2:
            delimiter = "\t" if "\t" in line else ","
            yield from csv.reader(chain((line,), lines), delimiter=delimiter)
            return
        if line.strip():
            yield [line]


def _lines(stream):
    length = 0
    while line := stream.readline(1024*1024):
        length += len(line)
        _check(len(line) < 1024*1024 and length <= MAX_EXPANDED, LIMIT)
        _check("\x00" not in line)
        yield line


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


def _extract(source, size):
    """Parse a seekable view, without copying binary attachments into the engine."""
    _check(size > 0)
    try:
        magic = source.read(8)
        source.seek(0)
        if magic == olefile.MAGIC:
            return _catalog(_hwp(source, size), "HWP")
        if magic.startswith(b"PK"):
            return _catalog(_hwpx(source), "HWPX")
        return _catalog(_pasted(source), "TEXT")
    except CatalogError:
        raise
    except Exception:
        # Never expose document contents or OLE member names in diagnostics.
        raise CatalogError(INVALID) from None


def extract(raw):
    with BytesIO(raw) as source:
        return _extract(source, len(raw))


class _WindowFile(BufferedIOBase):
    """Seek over a browser Blob. Retain the header and at most 4 other windows."""

    def __init__(self, size, first, request):
        super().__init__()
        self.size = size
        self.first = first
        self.request = request
        self.pages = OrderedDict()
        self.pos = 0
        self.requests = 0

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, offset, whence=0):
        base = {0: 0, 1: self.pos, 2: self.size}[whence]
        if base + offset < 0:
            raise OSError("Negative seek")
        self.pos = base + offset
        return self.pos

    def _window(self, offset):
        if not offset:
            return self.first
        if offset not in self.pages:
            # Limit repeated seeks through a malformed container, not the size
            # of the user's file (embedded illustrations are never requested).
            self.requests += 1
            _check(self.requests <= 1024, LIMIT)
            if len(self.pages) == 4:
                self.pages.popitem(last=False)
            self.pages[offset] = self.request(offset)
        self.pages.move_to_end(offset)
        return self.pages[offset]

    def read(self, n=-1):
        end = self.size if n is None or n < 0 else min(self.size, self.pos+n)
        # OleFile and ZipFile access metadata in individual reads. Section
        # data is processed separately in small blocks below.
        _check(end-self.pos <= 16*1024*1024, LIMIT)
        parts = []
        while self.pos < end:
            offset = self.pos - self.pos % WINDOW
            data = self._window(offset)
            stop = min(end, offset + len(data))
            _check(stop > self.pos, ABORTED)
            parts.append(data[self.pos-offset:stop-offset])
            self.pos = stop
        return b"".join(parts)

    read1 = read


class _WindowRead:
    """The local parser asks for the next file range, never a path or URL."""

    def __init__(self, size, first):
        self.size = size
        self.next_offset = 0
        self.incoming = queue.SimpleQueue()
        self.outgoing = queue.SimpleQueue()
        self.stopped = threading.Event()
        self.worker = threading.Thread(target=self._run, args=(first,), daemon=True,
                                       name="Calix timetable")

    def _fetch(self, offset):
        _check(not self.stopped.is_set(), ABORTED)
        self.outgoing.put(offset)
        try:
            data = self.incoming.get(timeout=IDLE_SECONDS)
        except queue.Empty:
            raise CatalogError(ABORTED) from None
        _check(data and not self.stopped.is_set(), ABORTED)
        return data

    def _run(self, first):
        try:
            with _WindowFile(self.size, first, self._fetch) as view:
                result = _extract(view, self.size)
        except CatalogError as exc:
            result = str(exc)
        except Exception:
            result = INVALID
        self.outgoing.put(result)

    def cancel(self):
        self.stopped.set()
        self.incoming.put(None)

    def exchange(self, offset, chunk):
        _check(offset == self.next_offset and len(chunk) == min(WINDOW, self.size-offset), ABORTED)
        if offset == 0:
            self.worker.start()
        else:
            self.incoming.put(chunk)
        try:
            reply = self.outgoing.get(timeout=IDLE_SECONDS)
        except queue.Empty:
            raise CatalogError(ABORTED) from None
        if type(reply) is int:
            self.next_offset = reply
            return {"nextOffset": reply}
        if isinstance(reply, str):
            raise CatalogError(reply)
        return reply


class CatalogRead:
    """One active read per local engine. Keep every IPC line below 2 MiB."""

    def __init__(self):
        self.lock = threading.RLock()
        self.buffer = bytearray()
        self.token = self.deadline = self.stream = self.size = None

    def clear(self, timer=None):
        with self.lock:
            if timer is not None and self.deadline is not timer:
                return
            if self.deadline is not None:
                self.deadline.cancel()
            if self.stream is not None:
                self.stream.cancel()
            self.buffer.clear()
            self.token = self.deadline = self.stream = self.size = None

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
            ranged = p.get("seekable") is True
            _check(type(offset) is int and type(size) is int and 0 <= offset < size <= 2**53-1, ABORTED)
            if offset == 0:
                self.clear()
                self.token, self.size = key, size
            _check(self.token == key, ABORTED)
            try:
                _check(size == self.size and (not offset or ranged == (self.stream is not None)), ABORTED)
                data = p.get("document")
                _check(isinstance(data, str) and 0 < len(data) <= 1024*1024, LIMIT)
                try:
                    chunk = base64.b64decode(data, validate=True)
                except (TypeError, ValueError):
                    raise CatalogError(ABORTED) from None
                _check(0 < len(chunk) <= size-offset, ABORTED)
                if ranged:
                    if offset == 0 and len(chunk) == size:
                        self.clear()
                        return extract(chunk)
                    if offset == 0:
                        self.stream = _WindowRead(size, chunk)
                    answer = self.stream.exchange(offset, chunk)
                    if "nextOffset" not in answer:
                        self.clear()
                    return answer

                # Older clients send the whole document sequentially.
                _check(size <= MAX_BUFFERED, LIMIT)
                _check(len(self.buffer) == offset, ABORTED)
                self.buffer.extend(chunk)
                if len(self.buffer) < size:
                    if self.deadline is None:
                        timer = threading.Timer(IDLE_SECONDS, lambda: self.clear(timer))
                        timer.daemon = True
                        self.deadline = timer
                        timer.start()
                    return None
                raw, self.buffer = self.buffer, bytearray()
                self.clear()
            except Exception:
                self.clear()
                raise
        return extract(raw)
