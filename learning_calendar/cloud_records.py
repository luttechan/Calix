"""Portable records owned by Aurora. Never enumerate user folders or read media blobs."""
import json
import re
from datetime import date, datetime

from . import clock_style, research, semester_archive, cloud_deletions
from .calix_cloud_client import CloudError, fingerprint
from . import cloud_finance

CATALOG = "cloud_paper_catalog_v1"
IMPORTS = "cloud_account_imports_v1"
MOVES = "cloud_inventory_moves_v1"
TERMS = ("last_term_undergraduate", "last_term_graduate")
SCENES = ("clock_scene", "exam_scene")
DIGEST = re.compile("[a-f0-9]{64}")
INFO = ("title", "author", "keywords", "pages", "yearHint")


def require(ok):
    if not ok:
        raise CloudError("invalid")


def stored(store, key, initial):
    value = store.get_meta(key)
    return json.loads(value) if value else initial


def paper_catalog(store):
    papers = stored(store, CATALOG, {})
    # No locations, filenames, folder grants, path hashes or file contents.
    for digest, meta in store.db.execute("SELECT digest,info FROM research_files ORDER BY root,name DESC"):
        details = json.loads(meta)
        papers[digest] = {k: details[k] for k in INFO}
    return papers


def catalog_entry(store, digest):
    return stored(store, CATALOG, {}).get(digest)


def record_move(store):
    """Differentiate identical rolls made offline on distinct PCs."""
    from uuid import uuid4
    values = stored(store, MOVES, [])[-255:] + [uuid4().hex]
    store.set_meta(MOVES, json.dumps(values, separators=(",", ":")), _commit=False)


def no_media(records):
    records.update(avatar="", photos=[], cues={})
    for name in SCENES:
        scene = records.get(name)
        if scene:
            style = dict(scene["settings"], photoKey="")
            if style["scene"] == "photo":
                style["scene"] = "auto"
            records[name] = {"settings": style, "photo": ""}


def project(snapshot):
    """Treat older media as device-local when upgrading to record-only sync."""
    if not snapshot or snapshot.get("schema") == 1:
        return snapshot
    r = dict(snapshot["records"])
    no_media(r)
    if snapshot["schema"] == 2:
        r.pop("cues")
    return dict(snapshot, records=r)


def capture(api, records):
    from . import cloud_workspace

    store = api.store
    for index, name in enumerate(SCENES):
        records[name] = {"settings": clock_style.read(store, bool(index)), "photo": ""}
    no_media(records)
    reads = [dict(row) for row in store.db.execute(
        "SELECT digest,day,opened,hits FROM research_reads ORDER BY digest,day"
    )]
    value = {
        "version": 1,
        "semester": semester_archive.export_local(store),
        "terms": {key: store.get_meta(key) for key in TERMS if store.get_meta(key)},
        "research": research.export_local(store),
        "catalog": paper_catalog(store),
        "reads": reads,
        "imports": stored(store, IMPORTS, []),
        "moves": stored(store, MOVES, []),
        "workspace": cloud_workspace.capture(api),
    }
    finance = cloud_finance.capture(store)
    if finance is not None:
        value["finance"] = finance
    cloud_deletions.capture(store, records, value)
    return value


def has_content(records):
    value = records.get("transfer")
    return bool(value and (value.get("removed") or value.get("finance")
                           or any(value["semester"].values()) or value["terms"] or value["research"]
                           or value["catalog"] or value["reads"] or any(value["workspace"].values())))


def validate(data, records):
    from . import cloud_workspace
    value = data.pop("transfer")
    require(isinstance(value, dict) and set(value) - {"removed", "finance"} == {
        "version", "semester", "terms", "research", "catalog", "reads", "imports", "moves", "workspace"
    })
    cloud_deletions.validate(value.get("removed", []), "day" in records["planner"])
    require(type(value["version"]) is int and value["version"] == 1)
    require(records["avatar"] == "" and records["photos"] == [] and records["cues"] == {})
    for name in SCENES:
        require(records[name]["settings"]["photoKey"] == "" and records[name]["photo"] == "")
    terms = value["terms"]
    require(isinstance(terms, dict) and set(terms) <= set(TERMS))
    for term in terms.values():
        require(isinstance(term, str) and 0 < len(term) <= 120 and term.isprintable())
    for key, length, limit in (("imports", 64, 10000), ("moves", 32, 256)):
        rows = value[key]
        require(isinstance(rows, list) and len(rows) <= limit and len(rows) == len(set(rows)))
        require(all(isinstance(x, str) and re.fullmatch("[a-f0-9]+", x) and len(x) == length for x in rows))
    require(isinstance(value["catalog"], dict))
    for digest, row in value["catalog"].items():
        require(DIGEST.fullmatch(digest) and isinstance(row, dict) and set(row) == set(INFO))
        require(type(row["pages"]) is int and 0 <= row["pages"] <= 1_000_000)
        require(all(isinstance(row[k], str) and len(row[k]) <= 512 for k in INFO if k != "pages"))
    require(isinstance(value["reads"], list))
    seen = set()
    for row in value["reads"]:
        require(isinstance(row, dict) and set(row) == {"digest", "day", "opened", "hits"})
        require(DIGEST.fullmatch(row["digest"]) and date.fromisoformat(row["day"]).isoformat() == row["day"])
        require(datetime.fromisoformat(row["opened"]).tzinfo is not None)
        require(type(row["hits"]) is int and 0 < row["hits"] < 2**53)
        key = (row["digest"], row["day"])
        require(key not in seen)
        seen.add(key)
    if "finance" in value:
        cloud_finance.validate(value["finance"])
    cloud_workspace.validate(value["workspace"])
    data["research"] = value["research"]
    data["semester_history"] = value["semester"]
    return value


def restore_db(store, value):
    # Called inside the same transaction as the regular backup restore.
    if "finance" in value:
        cloud_finance.restore(store, value["finance"])
    for key, name in ((CATALOG, "catalog"), (IMPORTS, "imports"), (MOVES, "moves")):
        store.set_meta(key, json.dumps(value[name], ensure_ascii=False, separators=(",", ":")), _commit=False)
    for key in TERMS:
        store.set_meta(key, value["terms"].get(key, ""), _commit=False)
    store.db.execute("DELETE FROM research_reads")
    store.db.executemany(
        "INSERT INTO research_reads(digest,day,opened,hits) VALUES(:digest,:day,:opened,:hits)", value["reads"]
    )


def restore_scene(store, scene, exam=False):
    # Keep a local photograph and its active selection when applying remote settings.
    current = clock_style.read(store, exam)
    style = dict(scene["settings"], photoKey=current["photoKey"])
    if current["scene"] == "photo":
        style["scene"] = "photo"
    clock_style.save(store, style, exam=exam)


def _read_count(a, b, old):
    hits = max(a["hits"], b["hits"])
    if old:
        hits = max(hits, a["hits"] + b["hits"] - old["hits"])
    return dict(a, hits=hits, opened=max(a["opened"], b["opened"]))


def _notes(left, right, prior):
    from .cloud_merge import _rows, _both, _stamp

    def combine(a, b, old):
        if a["kind"] != b["kind"]:
            raise CloudError("conflict")
        item = _both(a, b, old)
        for k in ("note", "action", "method", "finding", "question", "limits", "quote"):
            x, y = a.get(k), b.get(k)
            previous = (old or {}).get(k)
            if x and y and x != y and previous not in (x, y) and isinstance(x, str) and isinstance(y, str):
                item[k] = y if x in y else x if y in x else y + "\n\n" + x
        if item not in (a, b):
            item["rev"] = fingerprint(item)[:32]
        return item

    merged = _rows(left, right, prior, conflict=combine)
    degrees = [r for r in merged if r["kind"] == "degree" and not r["archived"]]
    if len(degrees) > 1:
        active = max(degrees, key=_stamp)
        for row in degrees:
            if row is not active:
                row["archived"] = True
                row["rev"] = fingerprint(row)[:32]
    return merged


def merge(a, b, prior, sessions, *, direction=None):
    from . import cloud_workspace
    from .cloud_merge import _fields, _rows, _both

    if a is None or b is None:
        return a or b
    old = prior or {}
    first, second = a["semester"], b["semester"]
    links = _rows(first["links"], second["links"], key="session_id", conflict=_both)
    available = {r["id"] for r in sessions}

    def archive_key(row):
        return row["name"], row["savedAt"]

    def immutable(x, y, previous):
        raise CloudError("conflict")

    # Append-only event IDs let us distinguish independent rolls even if the balances are identical.
    moves = list(dict.fromkeys([*b["moves"], *a["moves"]]))[-256:]
    finance = cloud_finance.merge(a.get("finance"), b.get("finance"), old.get("finance"), direction)
    return {
        "version": 1,
        **({"finance": finance} if finance is not None else {}),
        "semester": {
            "links": sorted([r for r in links if r["session_id"] in available], key=lambda r: r["session_id"]),
            "archives": sorted(_rows(first["archives"], second["archives"],
                                     key=archive_key, conflict=immutable), key=lambda r: r["savedAt"]),
        },
        "terms": _fields(a["terms"], b["terms"], old.get("terms")),
        "research": _notes(a["research"], b["research"], old.get("research")),
        "catalog": _fields(a["catalog"], b["catalog"], old.get("catalog")),
        "reads": sorted(_rows(a["reads"], b["reads"], old.get("reads"),
                              key=lambda r: (r["digest"], r["day"]), conflict=_read_count),
                        key=lambda r: (r["digest"], r["day"])),
        "imports": sorted(set(a["imports"]) | set(b["imports"])),
        "moves": moves,
        "workspace": cloud_workspace.merge(a["workspace"], b["workspace"], old.get("workspace")),
    }
