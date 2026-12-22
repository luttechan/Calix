import pytest

from learning_calendar import enrollment, grades, planner, timetable_terms
from learning_calendar.storage import Store
from learning_calendar.local_backup import write_backup, read_backup, restore_backup

MAIN = "2027학년도 1학기"
PAST = "2020학년도 겨울 계절학기"


@pytest.fixture
def owner(tmp_path):
    store = Store(tmp_path / "plan.db")
    grades.initialize(store)
    timetable_terms.update(store, "configure", MAIN)
    for term in (PAST, "2031학년도 2학기", "대학원 2024학년도 1학기"):
        timetable_terms.update(store, "add", term)
    yield store
    store.close()


def sheet():
    return {
        "year": 2022, "track": "복수전공", "target": 130, "earned": 96, "limit": 19,
        "areas": [{"id": "major", "name": "주전공", "year": 2023, "target": 42, "earned": 24}],
        "milestones": [{"id": "foreign", "name": "언어 인증", "done": False}],
        "courses": [{
            "id": "c1", "title": "의미론", "professor": "김교수", "code": "L1", "section": "01",
            "area": "major", "credits": 3, "plans": ["A", "B"], "retake": False, "memo": "",
            "mode": "class", "slots": [
                {"day": 1, "start": "13:00", "end": "14:00", "room": "101"},
                {"day": 3, "start": "10:00", "end": "12:00", "room": "201"},
            ],
        }],
    }


def call(store, op="read", term=MAIN, **fields):
    return enrollment.dispatch(store, op, {"context": planner.context(store), "semester": term, **fields})


def save(store, doc, term=MAIN):
    prev = call(store, term=term)
    return call(store, "save", term=term, revision=prev["revision"], sheet=doc)


def test_historical_and_future_semesters_are_independent(owner, tmp_path):
    doc = sheet()
    save(owner, doc, term=PAST)
    doc2 = dict(doc, year=2019, target=120)
    save(owner, doc2, term="2031학년도 2학기")
    assert call(owner)["sheet"] is None
    assert call(owner, term=PAST)["sheet"] == doc
    assert call(owner, term="2031학년도 2학기")["sheet"] == doc2
    assert owner.timetable_config()["main"] == MAIN
    assert owner.timetable(all_terms=True) == []
    path = tmp_path / "course.calix"
    write_backup(path, owner, tmp_path)
    save(owner, dict(doc, year=2020), term=PAST)
    restore_backup(read_backup(path), owner, tmp_path)
    assert call(owner, term=PAST)["sheet"] == doc
    with pytest.raises(ValueError):
        call(owner, term="대학원 2024학년도 1학기")


def test_old_revision_or_other_user_cannot_apply(owner):
    rev = call(owner)["revision"]
    saved = save(owner, sheet())
    for rev_, ctx in ((rev, planner.context(owner)), (saved["revision"], "changed")):
        for op in ("apply", "save"):
            with pytest.raises(ValueError):
                call(owner, op, choice="A", sheet=sheet(), revision=rev_, context=ctx)
    assert not owner.timetable()


def test_apply_does_not_duplicate_or_change_other_terms(owner):
    doc = sheet()
    doc["courses"].append(dict(doc["courses"][0], id="virtual", title="비동기", code="L2",
                               plans=["A"], mode="online", slots=[]))
    rev = save(owner, doc)["revision"]
    assert call(owner, "apply", revision=rev, choice="A") == {"added": 2, "kept": 0}
    assert call(owner, "apply", revision=rev, choice="A") == {"added": 0, "kept": 2}
    assert len(owner.timetable()) == 3
    assert owner.timetable_config()["main"] == MAIN
    assert not grades.read(owner, MAIN)["items"]


def test_conflict_rolls_back_every_slot(owner):
    owner.add_timetable(0, 3, "11:30", "13:00", title="논리학")
    prior = owner.timetable()
    rev = save(owner, sheet())["revision"]
    with pytest.raises(ValueError):
        call(owner, "apply", choice="B", revision=rev)
    assert owner.timetable() == prior


@pytest.mark.parametrize("case", ["limit", "code", "pending", "empty"])
def test_incomplete_choices_never_write(owner, case):
    doc = sheet()
    if case == "limit":
        doc["limit"] = 2.5
    if case == "code":
        doc["courses"].append(dict(doc["courses"][0], id="x", title="다른 분반", code="l1", slots=[], mode="online"))
    if case == "pending":
        doc["courses"][0].update(mode="pending", slots=[])
    revision = save(owner, doc)["revision"]
    with pytest.raises(ValueError):
        call(owner, "apply", choice="C" if case == "empty" else "A", revision=revision)
    assert not owner.timetable()


def test_bad_fields_rejected():
    for value in (-1, float("inf"), float("nan"), 2.1234, False, "3", None):
        doc = sheet()
        doc["courses"][0]["credits"] = value
        with pytest.raises(ValueError):
            enrollment.validate_sheet(doc)
    for key, value in [("area", "na"), ("plans", ["B", "B"]), ("section", 0), ("mode", "none")]:
        doc = sheet()
        doc["courses"][0][key] = value
        with pytest.raises(ValueError):
            enrollment.validate_sheet(doc)
    doc = sheet()
    doc["courses"][0]["slots"][1]["day"] = 1
    doc["courses"][0]["slots"][1]["end"] = "13:45"
    with pytest.raises(ValueError):
        enrollment.validate_sheet(doc)


def test_earned_is_by_program_and_strictly_before_planned_term(owner):
    with owner.db:
        for term in (MAIN, PAST, "2031학년도 2학기", "대학원 2024학년도 1학기"):
            for idx, grade in enumerate(["A+", "P", "F", "NP", "", "B+"]):
                owner.db.execute("INSERT INTO grade_items VALUES(?,?,?,?,?,?,?)",
                                 (term, str(idx), "수업", 1.5, grade, "전공", int(idx == 5)))
    assert call(owner, "earned") == {"credits": 3, "areas": {"전공": 3}}
    assert call(owner, "earned", term=PAST)["credits"] == 0
    assert call(owner, "earned", term="2031학년도 2학기")["credits"] == 6

def bufs_doc(cohort=2021):
    data = sheet()
    data["bufs"] = {
        "cohort": cohort, "basis": cohort, "kind": "standard", "major": "", "need": None,
        "path": "single" if cohort <= 2021 else "double", "mode": "rules", "enabled": True,
        "reports": {}, "scores": {"total": 55}, "status": {}, "quota": "normal", "previous": None,
        "gpa": None, "carry": False, "caution": False, "special": None, "seasonal": 0,
        "repeated": 0, "ocu": 0
    }
    data["courses"][0]["school"] = {"area": "elective", "bonus": "normal", "prior": "", "included": False}
    return data


def test_six_independent_audits_persist_without_original_files(owner):
    data = bufs_doc()
    p = data["bufs"]
    p["mode"] = "pdf"
    for y in range(2021, 2027):
        p["reports"][str(y)] = {
            "term": "2026-1", "cells": {"total": [130, 80, 50], "major": [36, 40, 0],
                                        "general": [40, 37, 3], "elective": [36, 16, 20] if y >= 2024 else [None, 16, None]},
            "pending": ["ABC001"], "pendingCredits": 3, "unclassified": False, "flags": {"service": True},
        }
    save(owner, data)
    assert call(owner)["sheet"] == data
    assert enrollment.validate(enrollment.export_records(owner))[MAIN]["sheet"] == data
    p["reports"]["2022"]["cells"]["total"] = [130, 75, 55]
    with pytest.raises(ValueError):
        save(owner, data)
    p["reports"]["2022"]["cells"]["total"] = [130, 80, 50]
    for personal in ("student", "fullName", "filename", "raw", "gpa"):
        p["reports"]["2021"][personal] = "unexpected"
        with pytest.raises(ValueError):
            save(owner, data)
        del p["reports"]["2021"][personal]
    assert call(owner)["sheet"] == data


@pytest.mark.parametrize("cohort", range(2016, 2027))
def test_bufs_historical_rules_are_independent_of_report_year(cohort):
    from learning_calendar import bufs
    s = bufs_doc(cohort)
    policy = s["bufs"]
    rows = s["courses"]
    policy["basis"] = 2026
    bufs.validate(policy)
    assert bufs.application_limit(policy, MAIN, rows) == (19 if cohort <= 2022 else 18)
    policy.update(carry=True, previous=17.5)
    assert bufs.application_limit(policy, MAIN, rows) == (20.5 if cohort <= 2022 else 18)
    policy["gpa"] = 4.0
    assert bufs.application_limit(policy, MAIN, rows) == (22 if cohort <= 2022 else 21)
    policy["seasonal"] = 21.5
    assert bufs.application_limit(policy, PAST, rows) == 2.5
    rows[0].update(credits=7, retake=True)
    if cohort >= 2019:
        with pytest.raises(ValueError, match="재수강"):
            bufs.application_limit(policy, MAIN, rows)
    else:
        assert bufs.application_limit(policy, MAIN, rows) == 22


def test_bufs_limit_and_retry_checks_cannot_be_skipped_at_apply(owner):
    doc = bufs_doc(2024)
    doc["limit"] = 99
    row = doc["courses"][0]
    for credits, previous, reason in ((19, "", "한도"), (2, "B", "재수강")):
        row.update(credits=credits, retake=bool(previous))
        row["school"]["prior"] = previous
        rev = save(owner, doc)["revision"]
        with pytest.raises(ValueError, match=reason):
            call(owner, "apply", revision=rev, choice="A")
    doc["bufs"]["ocu"] = 23
    row.update(retake=False)
    row["school"]["bonus"] = "ocu"
    rev = save(owner, doc)["revision"]
    with pytest.raises(ValueError, match="OCU"):
        call(owner, "apply", revision=rev, choice="A")
    assert not owner.timetable(all_terms=True)


@pytest.mark.parametrize("attr,value", [
    ("cohort", 2015), ("basis", 2027), ("enabled", 1), ("mode", "pdf"), ("status", {"unknown": "yes"}),
    ("scores", {"total": -1}), ("previous", float("inf")), ("gpa", 4.51), ("special", True),
    ("reports", {"2021": []}), ("kind", []), ("quota", "custom")
])
def test_invalid_bufs_fields_are_rejected(attr, value):
    doc = bufs_doc()
    doc["bufs"][attr] = value
    with pytest.raises(ValueError):
        enrollment.validate_sheet(doc)


@pytest.mark.parametrize(("cohort", "ceiling"), [(2016, 19), (2022, 19), (2023, 18), (2026, 18)])
def test_bufs_counselling_class_restores_only_standard_quota(cohort, ceiling):
    from learning_calendar.bufs import application_limit

    policy = bufs_doc(cohort)["bufs"]
    policy.update(caution=True, previous=14, carry=True)
    assert application_limit(policy, MAIN, []) == ceiling - 2
    for code in ("gs1401", " GS1402 "):
        assert application_limit(policy, MAIN, [{"code": code, "credits": 1, "retake": False}]) == ceiling
    assert application_limit(policy, MAIN, [{"code": "GS1403", "credits": 1, "retake": False}]) == ceiling - 2
