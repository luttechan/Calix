"""The installer takes no arguments from a webview and only runs verified bytes."""
from hashlib import sha256
from threading import Event

import pytest
import requests

from desktop import engine_companion_install as setup


class Reply:
    def __init__(self, data=b"", redirect=None):
        self.headers = {"Location": redirect} if redirect else {}
        self.is_redirect = bool(redirect)
        self.status_code = 302 if redirect else 200
        self.data = data

    def __enter__(self):
        return self

    def __exit__(self, *args):
        pass

    def iter_content(self, chunk_size):
        yield self.data[:2]
        yield self.data[2:]


@pytest.fixture
def install(monkeypatch):
    monkeypatch.setattr(setup, "SIZE", 4)
    monkeypatch.setattr(setup, "SHA256", sha256(b"good").hexdigest())
    files = []
    monkeypatch.setattr(setup, "silent_install", lambda path: files.append((path, path.read_bytes())))
    return setup.Install(), files


@pytest.mark.parametrize("payload", [b"bad!", b"bad", b"goodmore"])
def test_integrity_failure_never_launches(install, monkeypatch, payload):
    job, files = install
    monkeypatch.setattr(requests, "get", lambda *a, **k: Reply(payload))
    job.run()
    assert job.status()["phase"] == "invalid"
    assert files == []


@pytest.mark.parametrize("url", ["http://github.com/path", "https://github.com.example.org/",
                                   "https://github.com@host.test/file", "file:///a.exe"])
def test_untrusted_redirect_never_followed(install, monkeypatch, url):
    job, files = install
    sent = []
    def get(target, **opts):
        sent.append(target)
        assert opts["allow_redirects"] is False
        return Reply(redirect=url)
    monkeypatch.setattr(requests, "get", get)
    job.run()
    assert job.status()["phase"] == "invalid" and sent == [setup.URL] and not files


def test_one_click_verifies_once_and_removes_the_download(install, monkeypatch):
    job, files = install
    started, go = Event(), Event()
    def get(url, **opts):
        if url == setup.URL:
            started.set()
            assert go.wait(5)
            return Reply(redirect="https://release-assets.githubusercontent.com/test")
        return Reply(b"good")
    monkeypatch.setattr(requests,"get",get)
    assert job.status()["phase"] == "idle" and job.worker is None
    job.status(True)
    try:
        assert started.wait(5)
        thread=job.worker
        assert job.status(True)["phase"] == "downloading"
        assert job.worker is thread
    finally:
        go.set()
    job.worker.join(5)
    assert job.status()["phase"] == "finished"
    assert len(files) == 1 and files[0][1] == b"good"
    assert files[0][0].name == setup.SETUP and not files[0][0].exists()


def test_retry_after_interruption(install, monkeypatch):
    job, files = install
    def fail(*args, **kwargs):
        raise requests.Timeout()
    monkeypatch.setattr(requests, "get", fail)
    job.run()
    assert job.status()["phase"] == "network" and not files
    monkeypatch.setattr(requests, "get", lambda *a, **k: Reply(b"good"))
    job.run()
    assert job.status()["phase"] == "finished" and len(files) == 1
