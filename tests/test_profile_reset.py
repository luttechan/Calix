import sys
from pathlib import Path
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "desktop"))
from engine_api import EngineAPI


def test_reset_can_cancel_a_pending_login_without_leaving_engine_busy(tmp_path):
    import json, subprocess

    requests = [
        dict(id=i + 1, method=method, params=params)
        for i, (method, params) in enumerate(
            [
                ("sync", {}),
                ("data.reset", {"confirmation": "초기화"}),
                ("engine.state", {}),
                ("quit", {}),
            ]
        )
    ]
    result = subprocess.run(
        [
            sys.executable,
            str(ROOT / "desktop/engine_main.py"),
            "--data-dir",
            str(tmp_path),
        ],
        input="".join(json.dumps(row) + "\n" for row in requests),
        text=True,
        capture_output=True,
        encoding="utf-8",
        timeout=20,
    )
    assert result.returncode == 0, result.stderr
    messages = [json.loads(line) for line in result.stdout.splitlines()]
    assert next(row for row in messages if row.get("id") == 2)["result"] is True
    assert next(row for row in messages if row.get("id") == 3)["result"] == dict(
        loggedIn=False, busy=False
    )


def test_onboarding_and_home_message_survive_restart(tmp_path):
    api = EngineAPI(tmp_path)
    assert api.bootstrap()["preferences"]["onboarding_complete"] is False
    api.dispatch("onboarding.finish", {"nickname": "클로네", "theme": "purple", "department": "일본어과", "graduation_year": 2029, "graduation_month": 2})
    api.dispatch("profile.save", {"greeting": "좋은 하루예요, {닉네임}님."})
    api.close()
    reopened = EngineAPI(tmp_path)
    try:
        preferences = reopened.bootstrap()["preferences"]
        assert preferences["nickname"] == "클로네"
        assert (preferences["department"], preferences["graduation_year"]) == ("일본어과", 2029)
        assert preferences["graduation_month"] == 2
        assert preferences["theme"] == "purple"
        assert preferences["greeting"] == "좋은 하루예요, {닉네임}님."
        assert preferences["onboarding_complete"] is True
    finally:
        reopened.close()


@pytest.mark.parametrize("value", ["", "  ", "a" * 31, "이름\n다음", "이름\x00"])
def test_bad_nickname_cannot_complete_setup(tmp_path, value):
    api = EngineAPI(tmp_path)
    try:
        with pytest.raises(ValueError):
            api.dispatch("onboarding.finish", {"nickname": value, "theme": "pink"})
        assert api.bootstrap()["preferences"]["onboarding_complete"] is False
    finally:
        api.close()


def test_reset_needs_confirmation_and_clears_every_account_without_touching_other_files(
    tmp_path,
):
    api = EngineAPI(tmp_path)
    api.activate_account("101")
    api.dispatch("onboarding.finish", {"nickname": "테스트", "theme": "mint", "department": "컴퓨터공학과", "graduation_year": 2029, "graduation_month": 2})
    key = api.dispatch(
        "event.add",
        {"title": "보존 확인", "type_id": api.bootstrap()["types"][0]["id"]},
    )
    with pytest.raises(ValueError):
        api.dispatch("data.reset", {"confirmation": "아니요"})
    assert api.event(key).title == "보존 확인"
    api.activate_account("202")
    api.dispatch(
        "event.add",
        {"title": "다른 계정 일정", "type_id": api.bootstrap()["types"][0]["id"]},
    )
    (tmp_path / "private-diary.db").write_bytes(b"synthetic encrypted database")
    (tmp_path / "canvas_session.dpapi").write_bytes(b"synthetic session")
    (tmp_path / "unrelated.txt").write_text("keep", encoding="utf-8")
    api.dispatch("data.reset", {"confirmation": "초기화"})
    try:
        fresh = api.bootstrap()
        assert (
            not fresh["events"]
            and not fresh["courses"]
            and not fresh["tasks"]
            and not fresh["journals"]
        )
        assert fresh["preferences"]["onboarding_complete"] is False
        assert fresh["preferences"]["nickname"] == ""
        assert not (tmp_path / "learning-user-202.db").exists()
        assert not (tmp_path / "private-diary.db").exists()
        assert not (tmp_path / "canvas_session.dpapi").exists()
        assert not list(tmp_path.glob(".calix-reset-*"))
        assert (tmp_path / "unrelated.txt").read_text() == "keep"
    finally:
        api.close()

def test_required_graduation_profile_on_new_and_existing_accounts(tmp_path):
    from learning_calendar.preferences import write_settings

    write_settings(tmp_path / "settings.json", {
        "nickname": "기존 사용자", "onboarding_complete": True,
        "department": "컴퓨터공학과", "graduation_year": 2030,
    })
    api = EngineAPI(tmp_path)
    try:
        before = api.bootstrap()["preferences"]
        assert before["department"] == "컴퓨터공학과" and before["graduation_year"] == 2030
        assert before["graduation_month"] is None
        assert before["onboarding_complete"]
        api.dispatch("onboarding.finish", {"nickname": "기존 사용자"})
        with pytest.raises(ValueError, match="학과"):
            api.dispatch("profile.save", {"department": "   ", "graduation_year": 2029})
        for invalid in (True, "2029", 299, 2200):
            with pytest.raises(ValueError, match="졸업"):
                api.dispatch("profile.save", {"department": "컴퓨터공학과", "graduation_year": invalid})
        for invalid in (True, "2", 0, 13):
            with pytest.raises(ValueError, match="졸업 예정 월"):
                api.dispatch("profile.save", {"graduation_month": invalid})
        api.dispatch("profile.save", {"graduation_month": 8})
        api.dispatch("profile.save", {"greeting": "좋은 하루!"})
        after = api.bootstrap()["preferences"]
        assert (after["department"], after["graduation_year"]) == ("컴퓨터공학과", 2030)
        assert after["graduation_month"] == 8
        assert after["nickname"] == before["nickname"] and after["onboarding_complete"]
    finally:
        api.close()


@pytest.mark.parametrize("reset_primary", [False, True])
def test_reset_is_scoped_to_one_calix_profile(tmp_path, reset_primary):
    from engine_profiles import ACTIVE, OWNER, PRIMARY, PROFILES, account_id

    root = tmp_path / "device"
    root.mkdir()
    primary_id = account_id("first-profile")
    second_id = account_id("second-profile")
    second = root / PROFILES / second_id
    second.mkdir(parents=True)
    (root / OWNER).write_text(primary_id, encoding="ascii")
    (second / OWNER).write_text(second_id, encoding="ascii")
    other, active = (second_id, PRIMARY) if reset_primary else (PRIMARY, second_id)

    def open_profile(tag):
        (root / ACTIVE).write_text(tag, encoding="ascii")
        return EngineAPI(root)

    def seed(api, title):
        return api.dispatch(
            "event.add", {"title": title, "type_id": api.bootstrap()["types"][0]["id"]}
        )

    saved = open_profile(other)
    try:
        key = seed(saved, "별도 프로필")
    finally:
        saved.close()

    current = open_profile(active)
    backup = tmp_path / "export.calix"
    try:
        seed(current, "현재 프로필")
        current.dispatch("backup.export", {"path": str(backup)})
        exported = backup.read_bytes()
        assert exported
        current.dispatch("data.reset", {"confirmation": "초기화"})
        assert not current.bootstrap()["events"]
        assert backup.read_bytes() == exported
    finally:
        current.close()

    reopened = open_profile(other)
    try:
        assert reopened.event(key).title == "별도 프로필"
    finally:
        reopened.close()
