"""Term rollover must not depend on an active e-Class enrollment."""

from copy import deepcopy
import json
from pathlib import Path
import sys
from uuid import uuid4

import pytest

from learning_calendar import attendance, cloud_merge, cloud_snapshot, grades, semester_archive
from learning_calendar.local_backup import read_backup, restore_backup, write_backup
from learning_calendar.models import Course, Event

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "desktop"))
from engine_api import EngineAPI


@pytest.fixture
def api(tmp_path):
    engine = EngineAPI(tmp_path)
    try:
        yield engine
    finally:
        engine.close()


def seed(api):
    main = api.dispatch("semester.configure", dict(year=2026, term=2))
    course = Course(11, "세포생물학")
    db = api.store
    db.apply_batch([course], {
        (11, "assignment"): [
            Event("assignment:11:1", 11, course.name, "assignment", "세포 소기관", None, False),
        ],
        (11, "movie"): [
            Event("movie:11:1", 11, course.name, "movie", "세포 분열", None, True,
                  url="https://example.test/?session=private", week="3주차"),
        ],
    })
    db.set_event_local_state("assignment:11:1", manually_completed=True)
    db.set_note("assignment:11:1", "표 정리")
    db.set_meta(attendance.KEY, json.dumps({"11": dict(
        sources={"session": "private"},
        rows=[dict(key="lesson:11:3:1", course_id=11, course_name=course.name, title="3주차 1차시",
                   source="lesson", status="attendance", date="2026-09-19", week=3, lesson=1,
                   start_at="", due_at="", kind="normal")],
    )}))
    db.add_timetable(11, 1, "09:00", "10:15", semester=main)
    api.focus.add_subject("실험 세미나")
    api.focus.add_task("발표 준비")
    return main


def advance(api, previous):
    return api.dispatch("semester.main", dict(create=True, previous=previous, year=2027, term=1))


def course_names(api):
    return [course["name"] for course in api.bootstrap()["courses"]]


def test_fresh_start_and_offline_history_survive_restart(api, tmp_path):
    old = seed(api)
    personal = api.store.save_manual_event("가족 모임", 1)
    linked = api.store.save_manual_event("실습", 1, course_id=11)
    api.checklist.import_events(api.store.current_events())
    prior = api.bootstrap()
    assert prior["tasks"]
    new = advance(api, old)
    assert new == "2027학년도 1학기"
    active = api.bootstrap()
    assert active["mainTerm"] == new
    assert not active["courses"] and not active["tasks"] and not api.store.timetable()
    assert active["coursesByTerm"][old] == prior["courses"]
    assert [event["key"] for event in active["events"]] == [personal]
    assert not api.dispatch("attendance.read", {})
    assert not api.focus.subjects() and not api.focus.tasks()
    entry, = active["semesterArchives"]
    history = api.dispatch("semester.archive", entry)
    assert history["name"] == old and "private" not in json.dumps(history)
    c, = history["courses"]
    assert c["name"] == "세포생물학"
    assert {row["title"] for row in c["items"] if row["done"]} == {"세포 소기관", "세포 분열"}
    assert any(row["note"] == "표 정리" for row in c["items"])
    assert c["attendance"][0]["status"] == "attendance"
    assert history["subjects"] == ["실험 세미나"] and history["tasks"] == ["발표 준비"]

    course = Course(22, "새 학기 과목")
    # A stale server response must not erase the previous semester's titles or work.
    api.store.apply_batch([Course(11, "폐강"), course],
                          {(11, "assignment"): [], (11, "movie"): [], (22, "assignment"): []})
    with api.store.db:
        attendance.save(api.store, [course], {})
    api.focus.add_subject("통계 스터디")
    assert course_names(api) == ["새 학기 과목"]
    api.close()
    reopened = EngineAPI(tmp_path)
    try:
        assert reopened.dispatch("semester.archive", entry) == history
        assert course_names(reopened) == ["새 학기 과목"]
        reopened.dispatch("semester.main", dict(name=old, previous=new))
        assert course_names(reopened) == ["세포생물학"]
        assert reopened.focus.subjects() == ["실험 세미나"] and reopened.focus.tasks() == ["발표 준비"]
        assert len(reopened.dispatch("attendance.read", {})) == 1
        assert len(reopened.store.timetable()) == 1
        assert {e["key"] for e in reopened.bootstrap()["events"]} == {
            personal, linked, "movie:11:1", "assignment:11:1",
        }
        reopened.dispatch("semester.main", dict(name=new))
        assert reopened.focus.subjects() == ["통계 스터디"]
        assert len(reopened.bootstrap()["semesterArchives"]) == 2
    finally:
        reopened.close()


def test_archive_even_when_the_lms_removes_work_before_rollover(api):
    old = seed(api)
    removed = api.store.save_manual_event("삭제한 메모", 1, course_id=11)
    api.store.remove_manual_event(removed)
    api.store.apply_batch([Course(11, "세포생물학")], {(11, "assignment"): [], (11, "movie"): []})
    with api.store.db:
        attendance.save(api.store, [], {})
    advance(api, old)
    course, = api.dispatch("semester.archive", {"name": old})["courses"]
    assert {e["title"] for e in course["items"]} == {"세포 소기관", "세포 분열"}
    assert all(e["removed"] and e["done"] for e in course["items"])
    assert course["attendance"][0]["title"] == "3주차 1차시"


def test_empty_successful_course_responses_keep_last_attendance(api):
    old = seed(api)
    responses = {f"/learningx/api/v1/courses/11/{path}": {"data": data} for path, data in {
        "lessons": [], "lessons/attendances": [],
        "attendance_items": {"attendance_items": []},
        "attendance_items/summary": {"attendance_summaries": {}},
    }.items()}
    with api.store.db:
        attendance.save(api.store, [Course(11, "세포생물학")], {"responses": responses})
    assert api.dispatch("attendance.read", {}) == []  # no obsolete items in the live list
    with api.store.db:
        attendance.save(api.store, [Course(11, "세포생물학")], {"responses": responses})
        attendance.save(api.store, [], {})
    assert "private" not in api.store.get_meta(attendance.KEY)
    advance(api, old)
    assert api.dispatch("semester.archive", dict(name=old))["courses"][0]["attendance"][0]["status"] == "attendance"


def test_atomic_switch_save_failure_stale_or_duplicate_target(api, monkeypatch):
    old = seed(api)
    state = api.store.timetable_config()
    with pytest.raises(ValueError):
        advance(api, "변경 전 학기")
    with pytest.raises(ValueError):
        api.dispatch("semester.main", dict(create=True, year=2026, term=2))
    with pytest.raises(ValueError):
        api.dispatch("semester.main", dict(name="다른 학기"))
    api.dispatch("semester.main", dict(name=old))
    assert not api.bootstrap()["semesterArchives"]

    def fail(*_):
        raise OSError("disk full")

    monkeypatch.setattr("learning_calendar.timetable_terms.write", fail)
    with pytest.raises(OSError, match="disk full"):
        advance(api, old)
    assert api.store.timetable_config() == state
    assert not api.bootstrap()["semesterArchives"]
    assert api.focus.subjects() == ["실험 세미나"]
    assert course_names(api) == ["세포생물학"]


def test_sessions_and_course_moves_do_not_mix_terms(api):
    old = seed(api)
    api.focus.command(dict(action="begin", mode="free", activity="세포생물학, 복습", course_id=11,
                           review=True, work=25, short=5, long=15))
    api.focus.mark -= 12
    api.focus.tick()
    with pytest.raises(ValueError, match="학습 타이머"):
        advance(api, old)
    api.focus.command(dict(action="reset"))
    with api.store.db:
        for title in ("세포생물학, 기출", "개인 일정"):
            key = uuid4().hex
            api.store.db.execute("INSERT INTO focus_sessions VALUES(?,?,?)", (key, "2026-10-10", 64))
            api.store.db.execute("INSERT INTO focus_activities VALUES(?,?,0)", (key, title))
    stored = api.focus.history()
    new = advance(api, old)
    assert api.focus.history() == stored
    assert (api.focus.activity, api.focus.course_id, api.focus.review) == ("", 0, False)
    study = api.dispatch("semester.archive", dict(name=old))["study"]
    assert sorted(row["title"] for row in study) == ["세포생물학, 기출", "세포생물학, 복습"]
    assert all(row["courseId"] == 11 for row in study)
    assert sum(row["seconds"] for row in study) >= 76
    with pytest.raises(ValueError, match="현재 학기"):
        api.focus.command(dict(action="begin", mode="free", course_id=11, work=25, short=5, long=15))
    api.dispatch("semester.move", dict(source=old, target=new, course_ids=[11]))
    assert course_names(api) == ["세포생물학"]
    assert len(api.bootstrap()["events"]) == 2
    api.dispatch("semester.main", dict(name=old))
    assert not api.dispatch("semester.archive", dict(name=new))["study"]
    assert not course_names(api)
    assert api.dispatch("semester.archive", dict(name=old))["study"] == study


def test_legacy_roster_and_prepared_term_keep_their_own_classes(api):
    old = seed(api)
    new = api.dispatch("semester.add", dict(year=2027, term="여름"))
    api.store.add_timetable(0, 1, "14:00", "15:30", title="독일어", semester=new)
    with api.store.db:
        api.store.db.execute("INSERT INTO courses(id,name) VALUES(9,'기존 미지정 과목')")
    assert not api.bootstrap()["semesterArchives"]
    api.dispatch("timetable.term.main", dict(name=new))
    assert set(grades.course_rosters(api.store)[old]) == {11, 9}
    assert api.store.timetable()[0]["title"] == "독일어" and not course_names(api)
    api.store.apply_batch([Course(22, "새 과목")], {(22, "assignment"): []}, grade_semester=new)
    assert [r["title"] for r in grades.rows(api.store, new)] == ["새 과목"]
    assert len(grades.rows(api.store, old)) == 2


def test_archive_is_profile_local_and_round_trips_in_pc_backup(api, tmp_path):
    old = seed(api)
    new = advance(api, old)
    api.focus.command(dict(action="begin", mode="free", activity="발표", work=25, short=5, long=15))
    api.focus.mark -= 3
    api.focus.command(dict(action="reset"))
    original = semester_archive.export_local(api.store)
    assert original["links"] and original["links"][0]["semester"] == new
    live = cloud_snapshot.capture(api.store, api)
    assert "semester_history" not in live["records"]
    backup = tmp_path / "my.calix"
    write_backup(backup, api.store, tmp_path)
    value = read_backup(backup)
    assert value["semester_history"] == original
    other = EngineAPI(tmp_path / "other")
    try:
        assert not other.bootstrap()["semesterArchives"]
        with pytest.raises(ValueError):
            other.dispatch("semester.archive", dict(name=old))
        restore_backup(value, other.store, other.folder)
        assert semester_archive.export_local(other.store) == original
        other.dispatch("semester.main", {"name": old})
        assert other.focus.subjects() == ["실험 세미나"]
        # Older backups cannot erase a newer PC history.
        value.pop("semester_history")
        restore_backup(value, other.store, other.folder)
        assert {r["name"] for r in other.bootstrap()["semesterArchives"]} == {old, new}
        assert other.dispatch("semester.archive", dict(name=old))["courses"][0]["items"]
    finally:
        other.close()
    tampered = deepcopy(original)
    tampered["archives"][0]["data"]["courses"][0]["items"][0]["done"] = "yes"
    with pytest.raises(ValueError):
        semester_archive.validate_local(tampered, {row["session_id"] for row in original["links"]})


def test_cloud_switch_keeps_local_copy_and_does_not_mix_subjects(api, tmp_path):
    old = seed(api)
    before = cloud_snapshot.capture(api.store, api)
    new = advance(api, old)
    api.focus.add_subject("새 과목")
    after = cloud_snapshot.capture(api.store, api)
    merged = cloud_merge.merge(after, before, before)
    assert merged["records"]["schedule"]["timetable_config"]["main"] == new
    assert merged["records"]["focus_subjects"] == ["새 과목"]
    value = cloud_snapshot.validated(before, api.store, api)
    assert isinstance(value, dict)
    restore_backup(value, api.store, tmp_path, cloud=True)
    assert api.dispatch("semester.archive", dict(name=new))["subjects"] == ["새 과목"]
    assert api.dispatch("semester.archive", dict(name=old))["subjects"] == ["실험 세미나"]


def test_cloud_refresh_preserves_local_attendance_after_course_withdrawal(api, tmp_path):
    old = seed(api)
    responses = {f"/learningx/api/v1/courses/11/{path}": {"data": data} for path, data in {
        "lessons": [], "lessons/attendances": [],
        "attendance_items": {"attendance_items": []},
        "attendance_items/summary": {"attendance_summaries": {}},
    }.items()}
    with api.store.db:
        attendance.save(api.store, [Course(11, "세포생물학")], {"responses": responses})
    cloud = cloud_snapshot.capture(api.store, api)
    assert not cloud["records"]["portable"]["attendance"]
    restore_backup(cloud_snapshot.validated(cloud, api.store, api), api.store, tmp_path, cloud=True)
    assert not api.dispatch("attendance.read", {})
    advance(api, old)
    archive = api.dispatch("semester.archive", dict(name=old))
    assert [row["title"] for row in archive["courses"][0]["attendance"]] == ["3주차 1차시"]


def test_cloud_restore_invalidates_replaced_movie_cache(api, tmp_path):
    from learning_calendar import incremental

    seed(api)
    cloud = cloud_snapshot.capture(api.store, api)
    api.store.set_meta(incremental.KEY, json.dumps({"11": "a" * 64}))
    api.store.db.execute("UPDATE events SET title='다른 영상' WHERE kind='movie'")
    api.store.db.commit()
    restore_backup(cloud_snapshot.validated(cloud, api.store, api), api.store, tmp_path, cloud=True)
    assert next(e.title for e in api.store.current_events() if e.kind == "movie") == "세포 분열"
    assert not incremental.fingerprints(api.store)


def test_simultaneous_course_moves_on_two_pcs_keep_one_owner(api):
    first = seed(api)
    left_term = api.dispatch("semester.add", dict(year=2027, term=1))
    right_term = api.dispatch("semester.add", dict(year=2027, term=2))
    common = cloud_snapshot.capture(api.store, api)
    pc, server = deepcopy(common), deepcopy(common)
    key = "grade_canvas_rosters"
    pc["records"][key] = {first: [], left_term: [11]}
    server["records"][key] = {first: [], right_term: [11]}
    merged = cloud_merge.merge(pc, server, common)
    assert [s for s, ids in merged["records"][key].items() if 11 in ids] == [right_term]
    no_conflict = cloud_merge.merge(pc, common, common)
    assert [s for s, ids in no_conflict["records"][key].items() if 11 in ids] == [left_term]


def test_finished_round_allows_rollover_but_paused_zero_second_session_is_protected(api, monkeypatch):
    from learning_calendar import focus

    old = seed(api)
    now = 1000.
    monkeypatch.setattr(focus.time, "monotonic", lambda: now)
    command = api.focus.command
    command(dict(action="begin", mode="pomodoro", work=1, short=5, long=15,
                 course_id=11, activity="세포생물학"))
    command(dict(action="pause"))
    with pytest.raises(ValueError, match="학습 타이머"):
        advance(api, old)
    assert api.focus.state()["session_id"] and api.store.timetable_config()["main"] == old
    command(dict(action="start"))
    for _ in range(6):
        now += 10
        api.focus.tick()
    assert api.focus.state()["finished"]
    prior = api.focus.rewards()
    new = advance(api, old)
    assert not api.focus.state()["session_id"] and not api.focus.state()["finished"]
    assert api.focus.accepts_anki and api.focus.course_id == 0
    assert api.dispatch("semester.archive", dict(name=old))["study"][0]["seconds"] == 60
    assert api.focus.rewards() == prior
    api.dispatch("semester.main", dict(name=old, previous=new))
    assert api.focus.achievements()["total_seconds"] == 60


def test_paused_session_cannot_lose_its_course_during_transfer(api):
    old = seed(api)
    new = api.dispatch("semester.add", dict(year=2027, term=1))
    api.focus.command(dict(action="begin", mode="free", work=25, short=5, long=15,
                           course_id=11, activity="세포생물학"))
    paused = api.focus.command(dict(action="pause"))
    transfer = dict(source=old, target=new, course_ids=[11])
    with pytest.raises(ValueError, match="학습 타이머"):
        api.dispatch("semester.move", transfer)
    assert api.focus.state()["session_id"] == paused["session_id"] and course_names(api) == ["세포생물학"]
    api.focus.command(dict(action="reset"))
    api.dispatch("semester.move", transfer)
    assert api.focus.course_id == 0 and api.focus.activity == ""
    assert not course_names(api)


def test_focus_and_orchard_remain_global_even_with_same_name_in_two_terms(api, tmp_path, monkeypatch):
    from learning_calendar import focus

    now = 1000.
    monkeypatch.setattr(focus.time, "monotonic", lambda: now)
    def study(cid, minutes):
        nonlocal now
        api.focus.command(dict(action="begin", mode="free", work=25, short=5, long=15,
                               course_id=cid, activity="세포생물학"))
        for _ in range(minutes * 6):
            now += 10
            api.focus.tick()
        api.focus.command(dict(action="reset"))

    def balances(engine):
        state = engine.focus.rewards()
        home = engine.dispatch("focus.home.read", {"assistant": "clone"})
        return (engine.focus.achievements()["total_seconds"], state["points"], home["boxes"],
                home["next_roll"], state["earnedTier"], state["growth"], state["balance"])

    old = seed(api)
    study(11, 20)
    before = balances(api)
    assert before[:4] == (1200, 2, 0, 600)
    new = advance(api, old)
    assert balances(api) == before
    api.store.apply_batch([Course(22, "세포생물학")], {(22, "assignment"): []})
    study(22, 10)
    after = balances(api)
    assert after[:4] == (1800, 3, 1, 1800)
    for term in (old, new, old):
        api.dispatch("semester.main", dict(name=term))
        assert balances(api) == after
    for term, cid, seconds in ((old, 11, 1200), (new, 22, 600)):
        saved, = api.dispatch("semester.archive", dict(name=term))["study"]
        assert (saved["courseId"], saved["seconds"]) == (cid, seconds)
    assert len(api.bootstrap()["semesterArchives"]) == 2
    api.close()
    reopened = EngineAPI(tmp_path)
    try:
        assert balances(reopened) == after
    finally:
        reopened.close()


def test_transfer_preview_exposes_only_ids_with_grade_records(api):
    old = seed(api)
    api.store.db.execute(
        "INSERT INTO grade_items(semester,id,title,credits,grade) VALUES(?,?,?,?,?)",
        (old, "course:11", "세포생물학", 3, "A+"),
    )
    api.store.db.commit()
    assert api.dispatch("semester.roster", {"forMove": True}) == {
        "rosters": {old: [11]}, "protected": {old: [11]},
    }


def test_course_move_leaves_unrelated_anki_session_running(api):
    old = seed(api)
    new = api.dispatch("semester.add", dict(year=2027, term=1))
    api.focus.command(dict(action="begin", mode="free", work=25, short=5, long=15,
                           course_id=11, activity="세포생물학"))
    api.focus.command(dict(action="reset"))
    assert api.focus.observe_anki("독해")
    key = api.focus.key
    api.dispatch("semester.move", dict(source=old, target=new, course_ids=[11]))
    assert api.focus.running and api.focus.key == key and api.focus.activity == "Anki / 독해"
    api.focus.observe_anki(None)
    assert api.focus.course_id == 0 and api.focus.activity == ""
