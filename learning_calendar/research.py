"""Profile-local research notebook. No file paths or PDF bytes in exports."""
from datetime import datetime
import json
import re
from uuid import uuid4

from . import planner
from .models import KST
from .timetable_terms import program

LIMIT = 20000
KINDS = ("paper", "project", "note", "meeting", "task", "chapter", "requirement", "degree")
GRADUATE = {"chapter", "requirement", "degree"}
BAD = "연구 기록의 입력값을 확인하세요."
STALE = "연구 기록이 바뀌었습니다. 새로고침 후 다시 시도하세요."
TEXT = {
    "title": 300, "author": 300, "venue": 180, "doi": 200, "location": 160,
    "people": 180, "note": 12000, "action": 1500, "method": 2400, "finding": 3000,
    "question": 1500, "limits": 2000, "quote": 2500, "topic": 160,
}
TYPES = {
    "meeting": ("advisor", "seminar", "lab", "conference", "other"),
    "note": ("idea", "experiment", "reading", "analysis", "writing"),
    "degree": ("master", "doctoral", "integrated"),
}


def _need(ok, msg=BAD):
    if not ok:
        raise ValueError(msg)


def _text(text, size, lines=False):
    _need(isinstance(text, str) and len(text) <= size)
    if lines:
        text = text.replace("\r\n", "\n").replace("\r", "\n")
    _need(all(c.isprintable() or c in "\u200d\u00a0\u3000" or lines and c in "\n\t" for c in text))
    return text.strip()


def _id(value, *, paper=False):
    _need(isinstance(value, str) and re.fullmatch(r"[0-9a-f]{32}(?:[0-9a-f]{32})?" if paper else r"[0-9a-f]{32}", value))
    return value


def _list(values, limit, clean):
    _need(isinstance(values, list) and len(values) <= limit)
    return list(dict.fromkeys(clean(x) for x in values))


def _manuscript(value):
    _need(isinstance(value, dict) and set(value) == {"source", "groups"})
    source = value["source"]
    if source != "":
        _id(source, paper=True)
    groups = value["groups"]
    _need(isinstance(groups, list) and 2 <= len(groups) <= 48)
    result, names, ids, roles = [], set(), set(), set()
    for g in groups:
        _need(isinstance(g, dict) and set(g) == {"id", "name", "role", "papers"})
        key = _id(g["id"])
        name = _text(g["name"], 60)
        role = g["role"]
        _need(key not in ids and role in ("cite", "read") and name)
        _need((role, name.casefold()) not in names, "같은 분류에 동일한 이름이 있습니다.")
        papers = _list(g["papers"], 1000, lambda v: _id(v, paper=True))
        _need(source not in papers, "집필 원고는 참고문헌에서 제외하세요.")
        names.add((role, name.casefold()))
        ids.add(key)
        roles.add(role)
        result.append(dict(id=key, name=name, role=role, papers=papers))
    _need(len(roles) == 2 and sum(len(g["papers"]) for g in result) <= 4000)
    return dict(source=source, groups=result)


def _related(row):
    value = row.get("manuscript")
    if not value:
        return set()
    ids = {key for group in value["groups"] for key in group["papers"]}
    if value["source"]:
        ids.add(value["source"])
    return ids


def _keep_reference(store, key, graduate):
    db = store.db
    present = _get(db, key)
    if present:
        _need(present["kind"] == "paper", STALE)
        return
    # Save a minimal citation as well as the index key. Removing the folder
    # later must not erase the references in a manuscript or its local backup.
    details = db.execute("SELECT info FROM research_files WHERE digest=? LIMIT 1", (key,)).fetchone()
    from .cloud_records import catalog_entry
    info = json.loads(details[0]) if details else catalog_entry(store, key)
    _need(info, STALE)
    title = " ".join("".join(c if c.isprintable() else " " for c in info["title"]).split())
    _save(store, dict(id=key, kind="paper", title=title[:300] or key, author=info.get("author", ""),
                      year=info.get("yearHint", ""), target=min(9999999, info.get("pages", 0))), graduate)


def _arxiv_key(ident):
    return re.sub(r"v[0-9]+$", "", ident).casefold()



def _fields(row):
    _need(isinstance(row, dict))
    kind = row.get("kind")
    _need(kind in KINDS)
    out = dict(kind=kind, id=_id(row.get("id"), paper=kind == "paper"), rev=_id(row.get("rev")))
    out["updated"] = _text(row.get("updated"), 32)
    _need(datetime.fromisoformat(out["updated"]).isoformat(timespec="microseconds") == out["updated"])
    status = row.get("status", "todo")
    _need(status in ("todo", "doing", "done"))
    out["status"] = status
    for k, size in TEXT.items():
        out[k] = _text(row.get(k, ""), size, size > 300)
    _need(out["title"], "제목을 입력하세요.")
    if out["doi"]:
        value = re.sub(r"^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)", "", out["doi"], flags=re.I)
        _need(re.fullmatch(r"10\.[0-9]{4,9}/[^\s]+", value), "DOI를 확인하세요.")
        out["doi"] = value
    if "manuscript" in row:
        _need(kind == "project")
        out["manuscript"] = _manuscript(row["manuscript"])
    if row.get("arxiv"):
        from .arxiv import identifier
        _need(kind == "paper")
        out["arxiv"] = identifier(row["arxiv"])
    for k in ("pinned", "archived"):
        out[k] = row.get(k, False)
        _need(type(out[k]) is bool)
    out["day"] = planner._day(row["day"]) if row.get("day") else ""
    out["at"] = planner._clock(row["at"]) if row.get("at") else ""
    _need(not out["at"] or out["day"], "날짜를 먼저 선택하세요.")
    out["year"] = _text(row.get("year", ""), 4)
    _need(not out["year"] or re.fullmatch(r"[12][0-9]{3}", out["year"]), "발행 연도를 확인하세요.")
    out["project"] = _id(row["project"]) if row.get("project") else ""
    _need(kind != "project" or not out["project"])
    out["tags"] = _list(row.get("tags", []), 18, lambda k: _text(k, 40))
    _need(all(out["tags"]))
    out["links"] = _list(row.get("links", []), 100, lambda k: _id(k, paper=True))
    _need(out["id"] not in out["links"])
    for k in ("current", "target"):
        n = row.get(k, 0)
        _need(type(n) is int and 0 <= n <= 9999999)
        out[k] = n
    if kind in TYPES:
        out["type"] = row.get("type") or TYPES[kind][0]
        _need(out["type"] in TYPES[kind])
    return out


def validate(records):
    _need(isinstance(records, list) and len(records) <= LIMIT)
    result = [_fields(item) for item in records]
    known = {r["id"] for r in result if r["kind"] == "paper"}
    _need(all(_related(r) <= known for r in result))
    _need(len({r["id"] for r in result}) == len(result))
    _need(sum(r["kind"] == "degree" and not r["archived"] for r in result) <= 1)
    return result


def export_local(store):
    return [json.loads(r[0]) for r in store.db.execute("SELECT data FROM research_entries ORDER BY rowid DESC")]


def _write(db, item):
    db.execute("""INSERT INTO research_entries(id,kind,data) VALUES(?,?,?)
                  ON CONFLICT(id) DO UPDATE SET data=excluded.data""",
               (item["id"], item["kind"], json.dumps(item, ensure_ascii=False, separators=(",", ":"))))


def restore_local(store, records):
    # Older archives do not carry a notebook.
    if records is None:
        return
    rows = validate(records)
    store.db.execute("DELETE FROM research_entries")
    for row in reversed(rows):
        _write(store.db, row)


def _get(db, ident):
    row = db.execute("SELECT data FROM research_entries WHERE id=?", (ident,)).fetchone()
    return json.loads(row[0]) if row else None


def _save(store, raw, graduate):
    _need(isinstance(raw, dict))
    db = store.db
    ident = _id(raw["id"], paper=True) if raw.get("id") else uuid4().hex
    from .cloud_records import catalog_entry
    before = _get(db, ident)
    if before:
        _need(raw.get("rev") == before["rev"] and raw.get("kind", before["kind"]) == before["kind"], STALE)
    else:
        _need(not raw.get("rev"), STALE)
        _need(not raw.get("id") or (raw.get("kind") == "paper" and
              (db.execute("SELECT 1 FROM research_files WHERE digest=? LIMIT 1", (ident,)).fetchone()
               or catalog_entry(store, ident))), STALE)
        _need(db.execute("SELECT count(*) FROM research_entries").fetchone()[0] < LIMIT,
              "연구 기록 저장 한도 초과")
    item = _fields({**(before or {}), **raw, "id": ident, "rev": uuid4().hex,
                    "updated": datetime.now(KST).isoformat(timespec="microseconds")})
    _need(graduate or item["kind"] not in GRADUATE, "대학원 과정에서만 변경 가능")
    if item["kind"] == "degree" and not item["archived"]:
        for row in db.execute("SELECT data FROM research_entries WHERE kind='degree' AND id<>?", (ident,)):
            _need(json.loads(row[0])["archived"], STALE)
    if item["project"] and item["project"] != (before or {}).get("project"):
        parent = _get(db, item["project"])
        _need(parent and parent["kind"] == "project" and not parent["archived"], STALE)
    for paper in set(item["links"]) - set((before or {}).get("links", [])):
        _need(db.execute("""SELECT 1 FROM research_entries WHERE id=? AND kind='paper'
                            UNION ALL SELECT 1 FROM research_files WHERE digest=? LIMIT 1""",
                         (paper, paper)).fetchone() or catalog_entry(store, paper), STALE)
    if item.get("arxiv") and item["arxiv"] != (before or {}).get("arxiv"):
        key = _arxiv_key(item["arxiv"])
        for (raw,) in db.execute("SELECT data FROM research_entries WHERE kind='paper' AND id<>? AND instr(data, 'arxiv')>0", (ident,)):
            _need(_arxiv_key(json.loads(raw).get("arxiv","")) != key, "이미 등록한 논문입니다.")
    if item.get("manuscript"):
        for key in _related(item) - _related(before or {}):
            _keep_reference(store, key, graduate)
        if not before:
            _need(db.execute("SELECT count(*) FROM research_entries").fetchone()[0] < LIMIT,
                  "연구 기록 저장 한도 초과")
    _write(db, item)
    return item


def _attach(store, p):
    """Reconnect metadata and its references without moving or editing the document."""
    from . import paper_library

    old, new = _id(p.get("id"), paper=True), _id(p.get("digest"), paper=True)
    _need(len(new) == 64 and old != new)
    db = store.db
    with db:
        db.execute("BEGIN IMMEDIATE")
        item = _get(db, old)
        _need(item and item["kind"] == "paper" and not item["archived"] and item["rev"] == p.get("rev"), STALE)
        _need(not db.execute("SELECT 1 FROM research_files WHERE digest=?", (old,)).fetchone(), STALE)
        _need(not _get(db, new), "이미 서지가 연결된 파일입니다.")
        meta = db.execute("SELECT info FROM research_files WHERE digest=? LIMIT 1", (new,)).fetchone()
        _need(meta, STALE)
        paper_library._resolve(store, {"id": new})
        details = json.loads(meta[0])
        stamp = datetime.now(KST).isoformat(timespec="microseconds")
        # Preserve annotations and manual page counts, including an older edition.
        item.update(id=new, rev=uuid4().hex, updated=stamp,
                    links=[key for key in item["links"] if key != new],
                    target=item["target"] or details.get("pages", 0),
                    author=item["author"] or details.get("author", ""))
        _write(db, _fields(item))
        from .cloud_deletions import record
        record(db, "transfer.research", old)
        db.execute("DELETE FROM research_entries WHERE id=?", (old,))
        for (raw,) in db.execute("SELECT data FROM research_entries WHERE instr(data, ?) > 0", (old,)).fetchall():
            entry = json.loads(raw)
            if old not in entry["links"] and old not in _related(entry):
                continue
            if "manuscript" in entry:
                work = entry["manuscript"]
                if work["source"] == old:
                    work["source"] = new
                for group in work["groups"]:
                    group["papers"] = list(dict.fromkeys(new if k == old else k for k in group["papers"]))
            entry["links"] = list(dict.fromkeys(new if key == old else key for key in entry["links"]))
            entry.update(rev=uuid4().hex, updated=stamp)
            _write(db, entry)
        db.execute("""INSERT INTO research_reads(digest,day,opened,hits)
                      SELECT ?,day,opened,hits FROM research_reads WHERE digest=?
                      ON CONFLICT(digest,day) DO UPDATE SET opened=max(opened,excluded.opened),
                          hits=hits+excluded.hits""", (new, old))
        db.execute("DELETE FROM research_reads WHERE digest=?", (old,))
    return new


def _brief(store, graduate):
    """The home screen only needs labels, never the full index, paths or notes."""
    recent = store.db.execute("""
        SELECT r.digest, e.data, p.info FROM (
            SELECT digest, max(opened) AS last FROM research_reads GROUP BY digest
        ) r LEFT JOIN research_files p ON p.digest=r.digest
        LEFT JOIN research_entries e ON e.id=r.digest ORDER BY r.last DESC
        """)
    last = None
    catalog = None
    for digest, saved, metadata in recent:
        if not metadata:
            if catalog is None:
                from .cloud_records import stored, CATALOG
                catalog = stored(store, CATALOG, {})
            if digest not in catalog:
                continue
        data = json.loads(saved or metadata) if saved or metadata else catalog[digest]
        if not data.get("archived"):
            last = dict(id=digest, title=data["title"], kind="paper")
            break
    upcoming, pinned = [], []
    for kind, raw in store.db.execute("SELECT kind,data FROM research_entries"):
        if kind in GRADUATE and not graduate:
            continue
        row = json.loads(raw)
        if row["archived"]:
            continue
        brief = {key: row[key] for key in ("id", "title", "kind", "day", "at")}
        if (row["day"] and row["status"] != "done" and kind != "note"):
            upcoming.append(brief)
        elif row["pinned"]:
            pinned.append(brief)
    today = planner.today_key()
    # Never let long-overdue items hide an upcoming meeting.
    future = sorted((row for row in upcoming if row["day"] >= today),
                    key=lambda row: (row["day"], row["at"] or "24:00", row["title"]))
    overdue = sorted((row for row in upcoming if row["day"] < today),
                     key=lambda row: row["day"], reverse=True)
    upcoming = future[:1] + overdue[:1] + future[1:] + overdue[1:]
    return dict(upcoming=upcoming[:2], recent=last, pinned=pinned[:2], graduate=graduate)


def dispatch(api, method, p):
    from . import paper_library

    store = api.store
    if p.get("context") != planner.context(store):
        raise ValueError(STALE)
    graduate = program(store.timetable_config()["main"]) == "graduate"
    if method.startswith("research.arxiv_"):
        from . import arxiv
        return arxiv.dispatch(api, method, p)
    if method == "research.brief":
        return _brief(store, graduate)
    if method == "research.read":
        result = dict(entries=[r for r in export_local(store) if graduate or r["kind"] not in GRADUATE],
                      graduate=graduate, **paper_library.overview(store, api))
        # Never surface grade data outside a separately protected grades menu.
        if graduate and not api.security.policy["grades"]:
            from .grades import read as read_grades
            result["credits"] = sum(
                read_grades(store, term["name"])["summary"]["earned_credits"]
                for term in store.timetable_config()["terms"] if program(term["name"]) == "graduate"
            )
        return result
    if method in ("research.save", "research.batch"):
        batch = method == "research.batch"
        source = p.get("items") if batch else [p.get("item")]
        _need(isinstance(source, list) and 1 <= len(source) <= 120)
        with store.db:
            store.db.execute("BEGIN IMMEDIATE")
            result = [_save(store, row, graduate) for row in source]
            _need(len({item["id"] for item in result}) == len(result))
        return result if batch else result[0]
    if method == "research.attach":
        return _attach(store, p)
    if method == "research.delete":
        ident = _id(p.get("id"), paper=True)
        with store.db:
            store.db.execute("BEGIN IMMEDIATE")
            item = _get(store.db, ident)
            _need(item and item["rev"] == p.get("rev") and item["archived"], STALE)
            _need(graduate or item["kind"] not in GRADUATE)
            for row in export_local(store):
                if row["project"] == ident or ident in row["links"] or ident in _related(row):
                    raise ValueError("연결된 연구 기록을 먼저 해제하세요.")
            from .cloud_deletions import record
            record(store.db, "transfer.research", ident)
            store.db.execute("DELETE FROM research_entries WHERE id=?", (ident,))
        return True
    return paper_library.dispatch(api, method, p)
