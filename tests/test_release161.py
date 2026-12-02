import sys
from pathlib import Path
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "desktop"))
from engine_api import EngineAPI

PASSWORD = "Calix grade prerequisite phrase!"
POLICY = dict(main=False, timetable=False, grades=False, idle_minutes=5)


def test_grade_requests_work_without_password(tmp_path):
    api = EngineAPI(tmp_path)
    try:
        initial = api.dispatch("grades.read", {})
        assert not initial["items"]
        api.dispatch("grades.save", dict(title="Private course", credits=3, grade="A+"))
        saved = api.dispatch("grades.read", {})
        assert saved["summary"]["gpa"] == "4.50"
        api.dispatch("grades.delete", dict(id=saved["items"][0]["id"]))
        assert not api.dispatch("grades.read", {})["items"]
        api.dispatch("grades.scale", dict(scale="4.3"))
        assert api.dispatch("grades.read", {})["scale"] == "4.3"
    finally:
        api.close()


def test_configured_password_preserves_section_lock(tmp_path):
    api = EngineAPI(tmp_path)
    api.dispatch("security.setup", dict(password=PASSWORD, policy=POLICY))
    api.dispatch("grades.save", dict(title="Saved course", credits=3, grade="A+"))
    assert api.dispatch("grades.read", {})["summary"]["gpa"] == "4.50"
    api.close()
    api = EngineAPI(tmp_path)
    try:
        with pytest.raises(ValueError, match="잠금을 해제"):
            api.dispatch("grades.read", {})
        api.dispatch("security.unlock", dict(password=PASSWORD))
        assert api.dispatch("grades.read", {})["summary"]["gpa"] == "4.50"
    finally:
        api.close()
