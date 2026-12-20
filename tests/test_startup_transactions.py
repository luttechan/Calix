from learning_calendar import checklist_store
from learning_calendar.storage import Store
import pytest


def test_failed_first_run_can_reopen_with_no_partial_tables(tmp_path, monkeypatch):
    path = tmp_path / "learning.db"
    def fail(db):
        assert db.in_transaction and db.execute("PRAGMA foreign_keys").fetchone()[0] == 1
        db.execute("CREATE TABLE first_run_marker (n INTEGER)")
        raise RuntimeError("test failure")

    with monkeypatch.context() as patch:
        patch.setattr(checklist_store, "seed_defaults", fail)
        with pytest.raises(RuntimeError):
            Store(path)
    ready = Store(path)
    try:
        assert not ready.db.in_transaction
        assert not ready.db.execute("SELECT 1 FROM sqlite_master WHERE name='first_run_marker'").fetchone()
        assert ready.db.execute("SELECT count(*) FROM checklist_statuses").fetchone()[0] == 5
        ready.set_meta("test-persist", "original")
    finally:
        ready.close()
    reopened = Store(path)
    try:
        assert reopened.get_meta("test-persist") == "original"
        assert reopened.db.execute("PRAGMA foreign_keys").fetchone()[0] == 1
        assert reopened.db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        assert reopened.db.execute("SELECT count(*) FROM checklist_statuses").fetchone()[0] == 5
    finally:
        reopened.close()
