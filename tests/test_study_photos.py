from copy import deepcopy
import json
from pathlib import Path
from zipfile import ZipFile

import pytest

from learning_calendar import planner, study_photos as photos
from learning_calendar.local_backup import read_backup, restore_backup
from learning_calendar.storage import Store

DAY = "2028-03-01"


@pytest.fixture
def store(monkeypatch):
    monkeypatch.setattr(planner, "today_key", lambda: DAY)
    db = Store(":memory:")
    try:
        yield db
    finally:
        db.close()


def call(db, method, **params):
    return photos.dispatch(db, "album." + method, dict({"day": DAY, "context": planner.context(db)}, **params))


def image(width, height, key):
    frame = bytes([0, 0, 0, 157, 1, 42]) + width.to_bytes(2, "little") + height.to_bytes(2, "little") + key.to_bytes(2, "little")
    raw = b"RIFF" + (len(frame)+12).to_bytes(4, "little") + b"WEBPVP8 " + len(frame).to_bytes(4, "little") + frame
    return photos._url(raw)


def sample(key):
    return dict(image=image(1024, 1296, key), thumb=image(192, 192, key))


def ids(items):
    return [p["id"] for p in items]


def test_days_and_cover_selection_do_not_change_planner(store):
    current = planner._rev(store)
    yesterday = "2028-02-29"
    old = call(store, "add", photos=[sample(1)], day=yesterday, expected=[])
    entries = call(store, "add", photos=[sample(i) for i in range(4)], expected=[])
    assert call(store, "month") == {DAY: entries}
    assert call(store, "month", day=yesterday) == {yesterday: old}
    assert set(entries[0]) == {"id", "thumb"}
    assert call(store, "photo", id=ids(entries)[1]) == sample(1)["image"]
    assert ids(old)[0] != ids(entries)[1]
    with pytest.raises(ValueError):
        call(store, "add", photos=[sample(9)], expected=ids(entries))
    with pytest.raises(ValueError):
        call(store, "photo", id=ids(old)[0])
    ordered = call(store, "cover", expected=ids(entries), id=ids(entries)[2])
    assert ordered == [entries[2], *entries[:2], entries[3]]
    with pytest.raises(ValueError, match="첨부 사진"):
        call(store, "remove", expected=ids(entries), id=ids(entries)[2])
    kept = call(store, "remove", expected=ids(ordered), id=ids(entries)[2])
    assert kept == ordered[1:]
    assert planner._rev(store) == current
    assert sum(int(r["cover"]) for r in photos.manifest(store.db)) == 2


@pytest.mark.parametrize("bad", [
    {}, {"image": "file:///sample.png"}, {"image": "data:image/webp;base64,AH8"},
    {"image": image(1601, 600, 6)}, {"image": image(0, 1, 6)},
    {"thumb": image(190, 192, 6)}, {"thumb": "<svg/>"}, {"thumb": 0},
])
def test_invalid_or_duplicate_batch_never_partially_saves(store, bad):
    with pytest.raises(ValueError):
        call(store, "add", photos=[sample(1), {**sample(1), **bad}], expected=[])
    assert not call(store, "month")


def test_storage_budget_and_profile_checks(store, monkeypatch):
    with pytest.raises(ValueError):
        call(store, "month", context="retired")
    with pytest.raises(ValueError):
        call(store, "add", photos=[sample(1)], expected=[],day="2028-03-02")
    monkeypatch.setattr(photos, "STORAGE", 100)
    with pytest.raises(ValueError, match="저장 공간"):
        call(store, "add", photos=[sample(1), sample(2)], expected=[])
    assert not call(store, "month")


def test_summary_matches_planner_across_midnight_and_does_not_leak_metadata(store):
    with store.db:
        store.db.executemany("INSERT INTO focus_sessions VALUES(?,?,?)", [
            ("1"*32+"2028-02-29", "2028-02-29", 45), ("1"*32+DAY, DAY, 16),
            ("2", DAY, 1111), ("3","2028-02-28", 4500), ("4", DAY, 0)])
        store.db.execute("INSERT INTO focus_activities VALUES('2', 'private course', 1)")
        store.db.execute("INSERT INTO focus_rest VALUES(?, 3600)", (DAY,))
    result = call(store, "summary", start="2028-02-29", end=DAY)
    assert result == dict(start="2028-02-29", end=DAY, days={"2028-02-29": 45, DAY: 1127})
    assert sum(result["days"].values()) == 1172
    assert call(store, "summary", start=DAY, end=DAY)["days"] == {DAY: 1127}
    with pytest.raises(ValueError):
        call(store, "summary", start=DAY, end="2028-02-29")
    with pytest.raises(ValueError):
        call(store, "summary", start=DAY, end="2028-03-02")


def test_archive_round_trip_and_older_backup_preservation(tmp_path, monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).resolve().parents[1] / "desktop"))
    from engine_api import EngineAPI
    monkeypatch.setattr(planner, "today_key", lambda: DAY)
    api = EngineAPI(tmp_path)
    try:
        db = api.store
        context = planner.context(db)
        p = dict(day=DAY, context=context)
        path = tmp_path / "album.calix"
        api.dispatch("backup.export", dict(path=str(path)))
        legacy = read_backup(path)
        assert legacy["version"] == 7 and "study_photos" not in legacy
        entries = api.dispatch("album.add", dict(**p, expected=[], photos=[sample(1), sample(2)]))
        items = call(db, "cover", expected=ids(entries), id=ids(entries)[1])
        restore_backup(legacy, db, tmp_path)
        assert call(db, "month")[DAY] == items
        api.dispatch("backup.export", dict(path=str(path)))
        data = read_backup(path)
        assert data["version"] == 8
        assert len(data["study_photos"]) == 2
        modified = deepcopy(data)
        modified["study_photos"][0]["thumb"] = b"bad"
        with pytest.raises(ValueError):
            restore_backup(modified, db, tmp_path)
        assert call(db, "month")[DAY] == items
        call(db, "remove", expected=ids(items), id=ids(items)[0])
        api.dispatch("backup.restore", dict(path=str(path)))
        assert call(api.store, "month")[DAY] == items
        with ZipFile(path) as archive:
            members = [(f, archive.read(f)) for f in archive.namelist()]
        assert b"data:image/webp" not in members[0][1]
        for mode in ["identity", "cover", "tamper", "extra", "missing"]:
            with ZipFile(path, "w") as archive:
                src = json.loads(members[0][1])
                if mode == "cover":
                    src["study_photos"][0]["cover"] = True
                if mode == "identity":
                    src["study_photos"][0]["day"] = "2027-01-01"
                archive.writestr("calix.json", json.dumps(src))
                for name, raw in members[1:]:
                    if mode == "missing":
                        continue
                    archive.writestr(name, raw if mode != "tamper" else raw[:-1]+b"\xff")
                if mode == "extra":
                    archive.writestr("../unexpected", b"x")
            with pytest.raises(ValueError):
                read_backup(path)
    finally:
        api.close()


def test_book_cover_local_lazy_replacement_and_removal(store):
    def save(**values):
        return planner.dispatch(store, "planner.save", dict(rev=planner._rev(store), kind="book", item=values))["books"][0]

    def get(book, context=None):
        return planner.dispatch(store, "planner.cover", dict(context=context or planner.context(store),
                                book=book["id"], stamp=book["cover"]))

    art = image(500, 721, 2)
    first = save(title="강의", state="reading", coverPhoto=art)
    ident = first["id"]
    assert "coverPhoto" not in first and get(first) == art
    assert "cover" not in planner._get(store.db, "book", ident)
    with pytest.raises(ValueError):
        get(first, "stale-account")
    assert get(save(id=ident, page=42)) == art
    for value in ("file:///book.jpg", image(1700, 511, 1), "", False):
        with pytest.raises(ValueError):
            save(id=ident, page=43, coverPhoto=value)
        assert get(first) == art and planner._get(store.db, "book", ident)["page"] == 42
    second = save(id=ident, coverPhoto=image(500, 720, 9))
    assert get(second) == image(500, 720, 9)
    with pytest.raises(ValueError):
        get(first)
    assert "cover" not in save(id=ident, coverPhoto=None)
    assert not store.db.execute("SELECT book FROM planner_book_covers").fetchone()
    save(id=ident, coverPhoto=art)
    planner.dispatch(store, "planner.delete", dict(rev=planner._rev(store), kind="book", id=ident))
    assert not store.db.execute("SELECT book FROM planner_book_covers").fetchone()
