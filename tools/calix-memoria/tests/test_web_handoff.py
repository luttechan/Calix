"""AnkiWeb handoff tests. Only disposable libraries and a simulated Windows launcher."""
import io
import json
import zipfile

import pytest
from test_memoria import book, local, Problem, identifier

import handoff
import linking


def archive(*, extra=None, package=handoff.LINK_NAME):
    data = io.BytesIO()
    with zipfile.ZipFile(data, "w") as out:
        out.writestr("__init__.py", "# test")
        out.writestr("manifest.json", json.dumps({"package": package}))
        if extra:
            out.writestr(extra, "")
    return data.getvalue()


@pytest.fixture
def launcher(book, monkeypatch):
    path = book.lib.path
    calls = []
    monkeypatch.setattr(handoff, "official_app", lambda: path.parent/"anki.exe")
    monkeypatch.setattr(handoff, "link_archive", archive)
    monkeypatch.setattr(handoff, "launch", lambda exe, path: calls.append((path, book.lib.col is None)))
    return path, path.parent.parent/"addons21"/handoff.LINK_NAME, calls


def test_information_and_manual_open_do_not_install_link(book, launcher):
    path, folder, calls = launcher
    assert book("syncInfo") == dict(available=True, link=False, install=True)
    assert not folder.exists()
    result = book("sync", openDialog=True)
    assert result["launched"] and not result["auto"]
    assert calls == [(path, True)] and not folder.exists()
    assert book("syncWait", token=result["token"]) == dict(status="manual")


def test_install_with_consent_only_and_preserve_existing(book, launcher):
    path, folder, calls = launcher
    book("sync", installLink=True, openDialog=True)
    assert calls == [(path, True)]
    init = folder/"__init__.py"
    assert init.read_bytes() == b"# test"
    init.write_bytes(b"# older local copy")
    book("open", id=identifier(path))
    assert book("syncInfo") == dict(available=True, link=False, install=False, blocked=True)
    with pytest.raises(Problem, match="기존 확장"):
        book("sync", installLink=True)
    assert init.read_bytes() == b"# older local copy"
    assert calls == [(path, True)] and book.lib.path == path


@pytest.mark.parametrize("bundle", [None, archive(package="other"), archive(extra="../other.py")])
def test_no_partial_or_invalid_install(book, launcher, monkeypatch, bundle):
    path, folder, calls = launcher
    monkeypatch.setattr(handoff, "link_archive", lambda: bundle)
    with pytest.raises(Problem):
        book("sync", installLink=True, openDialog=True)
    assert not calls and not folder.exists()
    assert not list(path.parent.parent.glob(".memoria-link-*"))
    assert book.lib.path == path and book.lib.col


def test_unregistered_location_is_manual_only(book, launcher):
    path, folder, calls = launcher
    other = path.parent/"different.anki2"
    with pytest.raises(Problem) as e:
        handoff.install_link(book.lib.libs, other)
    assert e.value.code == "manual"
    assert not folder.exists() and not calls


@pytest.mark.parametrize("timeout", [False, True])
def test_auto_request_uses_matching_profile_once_even_if_reply_is_lost(book, launcher, monkeypatch, timeout):
    path, folder, calls = launcher
    result = book("sync", installLink=True, openDialog=True)
    assert result["auto"] and folder.exists()
    token = result["token"]
    with pytest.raises(Problem):
        book("syncWait", token="invalid")
    with pytest.raises(Problem):
        book("syncCheck", token="invalid")
    answers = iter([None, "busy", "ready"])
    actions = []

    def detect(libs, requested):
        assert requested == path
        return next(answers)

    class Waiting:
        def __init__(self, state):
            self.state = state

        def call(self, action, params):
            actions.append(action)
            if action == "open":
                assert params == {"id": identifier(path)}
                if self.state == "busy":
                    raise Problem("다른 작업 중", "inuse")
                return {"session": "same-library"}
            assert action == "sync" and params == {"session": "same-library", "ankiweb": True}
            if timeout:
                raise Problem("응답 없음", "link")
            return {}

    monkeypatch.setattr(linking, "detect", detect)
    monkeypatch.setattr(linking, "Link", Waiting)
    assert book("syncWait", token=token)["status"] == "waiting"
    assert book("syncWait", token=token)["status"] == "busy"
    assert book("syncWait", token=token)["status"] == ("check" if timeout else "sent")
    with pytest.raises(Problem):
        book("syncWait", token=token)
    with pytest.raises(Problem):
        book("syncCheck", token=token)
    assert calls == [(path, True)] and actions == ["open", "open", "sync"]


def test_expired_and_failed_launch_do_not_trigger_sync(book, launcher, monkeypatch):
    path, folder, calls = launcher
    result = book("sync", installLink=True, openDialog=True)
    book.lib.handoff["until"] = 0
    assert book("syncWait", token=result["token"]) == {"status": "manual"}
    book("open", id=identifier(path))

    def failed(exe, path):
        raise OSError("launcher unavailable")

    monkeypatch.setattr(handoff, "launch", failed)
    again = book("sync", openDialog=True)
    assert not again["launched"]
    assert book("syncWait", token=again["token"])["status"] == "manual"
    with pytest.raises(Problem):
        book("syncWait", token=result["token"])


def test_missing_desktop_app_never_closes_or_installs(book, launcher, monkeypatch):
    path, folder, calls = launcher
    monkeypatch.setattr(handoff, "official_app", lambda: None)
    assert book("syncInfo") == {"available": False, "link": False, "install": False}
    with pytest.raises(Problem) as e:
        book("sync", installLink=True)
    assert e.value.code == "anki" and not folder.exists()
    assert book.lib.path == path and not calls
