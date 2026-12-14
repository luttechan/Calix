"""Calendar photos live in the owning profile. Share summaries contain no diary fields."""
from __future__ import annotations

from collections import Counter
import base64
import binascii
import hashlib
import re
import zipfile

from . import clock_style, planner

PER_DAY = 4
FILE_LIMIT = 230_400
THUMB_LIMIT = 12_288
STORAGE = 128 * 1024 * 1024
COUNT = 8192
ERROR = "사진을 확인하세요."
ARCHIVE = "캘린더 사진 백업을 확인하세요."
EXCESS = "캘린더 사진 저장 공간이 부족합니다."
STALE = "첨부 사진이 변경됐습니다. 사진을 다시 여세요."


def _check(raw, small=False):
    if type(raw) is not bytes or len(raw) > (THUMB_LIMIT if small else FILE_LIMIT):
        raise ValueError(ERROR)
    try:
        width, height = clock_style.opaque_webp_size(raw)
    except ValueError:
        raise ValueError(ERROR) from None
    if small:
        if (width, height) != (192, 192):
            raise ValueError(ERROR)
    elif min(width, height) < 1 or max(width, height) > 1600:
        raise ValueError(ERROR)


def _decode(src, small=False):
    limit = THUMB_LIMIT if small else FILE_LIMIT
    if not isinstance(src, str) or len(src) > 4 * (limit // 3 + 1) + len(clock_style.PREFIX) or not src.startswith(clock_style.PREFIX):
        raise ValueError(ERROR)
    try:
        raw = base64.b64decode(src[len(clock_style.PREFIX):], validate=True)
    except (binascii.Error, ValueError):
        raise ValueError(ERROR) from None
    _check(raw, small)
    return raw


def _url(raw):
    return clock_style.PREFIX + base64.b64encode(raw).decode("ascii")


def _identity(day, photo):
    return hashlib.sha256(day.encode("ascii") + photo).hexdigest()[:32]



def _list(db, start, end):
    rows = db.execute("""
        SELECT day,id,thumb FROM study_photos WHERE day BETWEEN ? AND ?
        ORDER BY day,cover DESC,rowid
    """, (start, end))
    photos = {}
    for day, ident, thumb in rows:
        photos.setdefault(day, []).append(dict(id=ident, thumb=_url(thumb)))
    return photos


def _edit(db, method, day, params):
    current = [r[0] for r in db.execute(
        "SELECT id FROM study_photos WHERE day=? ORDER BY cover DESC,rowid", (day,))]
    if params.get("expected") != current:
        raise ValueError(STALE)
    if method == "album.add":
        entries = params.get("photos")
        if not isinstance(entries, list) or not entries or not all(isinstance(p, dict) for p in entries):
            raise ValueError(ERROR)
        if len(current) + len(entries) > PER_DAY:
            raise ValueError("사진은 하루에 4장까지 첨부할 수 있습니다.")
        count, used = db.execute(
            "SELECT COUNT(*),COALESCE(SUM(length(photo)+length(thumb)),0) FROM study_photos"
        ).fetchone()
        for entry in entries:
            photo = _decode(entry.get("image"))
            thumb = _decode(entry.get("thumb"), True)
            ident = _identity(day, photo)
            if ident in current:
                raise ValueError("이미 첨부한 사진입니다.")
            count += 1
            used += len(photo) + len(thumb)
            if count > COUNT or used > STORAGE:
                raise ValueError(EXCESS)
            db.execute("INSERT INTO study_photos(id, day, photo, thumb, cover) VALUES (?,?,?,?,?)",
                       (ident, day, photo, thumb, int(not current)))
            current.append(ident)
        return
    ident = params.get("id")
    if ident not in current:
        raise ValueError(STALE)
    if method == "album.remove":
        db.execute("DELETE FROM study_photos WHERE day=? AND id=?", (day, ident))
        current.remove(ident)
        if not current:
            return
        ident = current[0]
    elif method != "album.cover":
        raise ValueError(ERROR)
    db.execute("UPDATE study_photos SET cover=(id=?) WHERE day=?", (ident, day))


def _summary(db, params, today):
    start, end = planner._day(params.get("start")), planner._day(params.get("end"))
    if not start <= end <= today:
        raise ValueError("기간을 확인하세요.")
    # Match the planner, including sessions split between dates at midnight.
    rows = db.execute("""
        SELECT day, sum(seconds) FROM focus_sessions
        WHERE seconds > 0 AND day BETWEEN ? AND ? GROUP BY day ORDER BY day
    """, (start, end))
    return dict(start=start, end=end, days={day: seconds for day, seconds in rows})


def dispatch(store, method, params):
    if params.get("context") != planner.context(store):
        raise ValueError(planner.STALE)
    db = store.db
    today = planner.today_key()
    if method == "album.summary":
        return _summary(db, params, today)
    day = planner._day(params.get("day"))
    if method == "album.month":
        return _list(db, day[:7] + "-01", day[:7] + "-31")
    if method == "album.photo":
        ident = params.get("id")
        if not isinstance(ident, str) or not re.fullmatch(r"[0-9a-f]{32}", ident):
            raise ValueError(ERROR)
        row = db.execute("SELECT photo FROM study_photos WHERE day=? AND id=?", (day, ident)).fetchone()
        if not row:
            raise ValueError(STALE)
        return _url(row[0])
    if day > today:
        raise ValueError("오늘과 지난 날짜에만 기록할 수 있습니다.")
    with db:
        _edit(db, method, day, params)
        return _list(db, day, day).get(day, [])


def manifest(db):
    # Binary images stay outside the 64 MiB JSON budget and inside the encrypted
    # envelope whenever Calix password protection is enabled.
    rows = db.execute("SELECT day,id,cover,photo,thumb FROM study_photos ORDER BY rowid")
    return [dict(day=d, id=i, cover=bool(c), sha256=hashlib.sha256(photo + thumb).hexdigest())
            for d, i, c, photo, thumb in rows]


def write_entries(db, archive, items):
    for entry in items:
        ident = entry["id"]
        photo, thumb = db.execute("SELECT photo,thumb FROM study_photos WHERE id=?", (ident,)).fetchone()
        _check(photo)
        _check(thumb, True)
        data = len(thumb).to_bytes(4, "big") + thumb + photo
        archive.writestr("calendar/" + ident, data, compress_type=zipfile.ZIP_STORED)


def read_entries(archive, files, items):
    if not isinstance(items, list) or not 0 < len(items) <= COUNT or len(files) != len(items):
        raise ValueError(ARCHIVE)
    decoded = []
    total = 0
    for entry, info in zip(items, files):
        if (not isinstance(entry, dict) or set(entry) != {"id", "day", "cover", "sha256"}
                or not isinstance(entry["id"], str) or not re.fullmatch(r"[0-9a-f]{32}", entry["id"])
                or info.filename != "calendar/" + entry["id"] or info.compress_type != zipfile.ZIP_STORED
                or not 64 <= info.file_size <= FILE_LIMIT + THUMB_LIMIT + 4):
            raise ValueError(ARCHIVE)
        total += info.file_size - 4
        if total > STORAGE:
            raise ValueError(ARCHIVE)
        data = archive.read(info)
        pos = 4 + int.from_bytes(data[:4], "big")
        decoded.append(dict(entry, thumb=data[4:pos], photo=data[pos:]))
    validate(decoded)
    return decoded


def validate(items):
    if not isinstance(items, list) or not 0 < len(items) <= COUNT:
        raise ValueError(ARCHIVE)
    ids, count, covers = set(), Counter(), Counter()
    size = 0
    for entry in items:
        if not isinstance(entry, dict) or set(entry) != {"id", "day", "cover", "sha256", "photo", "thumb"}:
            raise ValueError(ARCHIVE)
        day = planner._day(entry["day"])
        photo, thumb = entry["photo"], entry["thumb"]
        _check(photo)
        _check(thumb, True)
        ident = _identity(day, photo)
        size += len(photo) + len(thumb)
        if (type(entry["cover"]) is not bool or entry["id"] != ident or ident in ids
                or size > STORAGE or entry["sha256"] != hashlib.sha256(photo + thumb).hexdigest()):
            raise ValueError(ARCHIVE)
        count[day] += 1
        covers[day] += entry["cover"]
        ids.add(ident)
    if any(count[d] > PER_DAY or covers[d] != 1 for d in count):
        raise ValueError(ARCHIVE)


def restore(db, items):
    # Called within the main profile transaction, after validate() succeeds.
    db.execute("DELETE FROM study_photos")
    db.executemany("INSERT INTO study_photos(id,day,photo,thumb,cover) VALUES (:id,:day,:photo,:thumb,:cover)", items)
