"""The installer takes no arguments from a webview and only runs verified bytes."""
import json
from hashlib import sha256
from threading import Event

import pytest
import requests

from desktop import engine_companion_install as setup
from learning_calendar import companion, companion_protocol as protocol

SETUP = "Calix-Companion-1.0.3-Setup-x64.exe"
URL = protocol.BASE + "/download/v1.0.3/" + SETUP
RELEASE = dict(product=protocol.PRODUCT, schema=1, kind="installer", version="1.0.3",
               name=SETUP, size=4, sha256=sha256(b"good").hexdigest(), content="1"*64)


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
    monkeypatch.setattr(setup, "fetch_release", lambda: RELEASE)
    monkeypatch.setattr(setup, "registered_version", lambda **kw: "1.0.2")
    monkeypatch.setattr(setup, "verify_install", lambda release: None)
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
    assert job.status()["phase"] == "invalid" and sent == [URL] and not files


def test_one_click_verifies_once_and_removes_the_download(install, monkeypatch):
    job, files = install
    started, go = Event(), Event()
    def get(url, **opts):
        if url == URL:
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
    assert files[0][0].name == SETUP and not files[0][0].exists()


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


@pytest.fixture
def signed(monkeypatch):
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec, utils
    private = ec.generate_private_key(ec.SECP256R1())
    public = private.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    monkeypatch.setattr(protocol, "PUBLIC_KEY", public)

    def seal(doc):
        wire = json.dumps(doc, sort_keys=True, separators=(",", ":"))
        r, s = utils.decode_dss_signature(private.sign(wire.encode("ascii"), ec.ECDSA(hashes.SHA256())))
        return json.dumps(dict(signed=wire, signature=f"{r:064x}{s:064x}")).encode("ascii")
    return seal


def test_feed_checks_actual_signature_and_product(signed, monkeypatch):
    wire = signed(RELEASE)
    def get(url, **kwargs):
        assert url == "https://github.com/luttechan/Calix-Companion/releases/latest/download/Calix-Companion.json"
        return Reply(wire)
    monkeypatch.setattr(requests, "get", get)
    assert setup.fetch_release() == RELEASE
    for corrupt in (wire.replace(b"1.0.3", b"1.0.4"), b"not json", b"x"*4097):
        with pytest.raises(protocol.IntegrityError):
            protocol.verify(corrupt, "installer")
    for fields in (dict(product="Other"), dict(schema=0), dict(name="../setup.exe"), dict(size=-1),
                   dict(version="v1.0.4"), dict(version="1.0.4-alpha"), dict(version="1.0.1"),
                   dict(kind="content"), dict(sha256=""), dict(content="x"*64)):
        with pytest.raises(protocol.IntegrityError):
            protocol.verify(signed({**RELEASE, **fields}), "installer")


def test_signed_install_requires_new_receipt_and_existing_id(tmp_path, signed, monkeypatch):
    folder = tmp_path / "Calix Companion"
    folder.mkdir()
    monkeypatch.setattr(companion, "installation_folder", lambda: folder)
    monkeypatch.setattr(setup, "installation_folder", lambda: folder)
    marker = folder / "install.id"
    marker.write_text("b"*32)
    raw = signed(dict(product=protocol.PRODUCT, schema=1, kind="content", version="1.0.3",
                      files={"orchard-companion-test.webp":[10, "2"*64]}))
    receipt = folder / "content" / "companion.json"
    receipt.parent.mkdir()
    receipt.write_bytes(raw)
    assert companion.registered_version() == "1.0.3"
    release = dict(RELEASE, content=sha256(raw).hexdigest())
    setup.verify_install(release)
    with pytest.raises(protocol.IntegrityError):
        setup.verify_install(RELEASE)
    for sentinel in ("removed", "updating"):
        (folder / sentinel).touch()
        assert not companion.registered_version()
        (folder / sentinel).unlink()
    receipt.write_bytes(raw.replace(b"1.0.3", b"1.0.4"))
    assert not companion.registered_version()
    receipt.write_bytes(raw)
    marker.unlink()
    with pytest.raises(protocol.IntegrityError):
        setup.verify_install(release)


def test_downgrade_is_not_started(monkeypatch, install):
    job, files = install
    monkeypatch.setattr(setup, "registered_version", lambda **kwargs: "1.1.0")
    monkeypatch.setattr(requests, "get", lambda *_a, **_kw: pytest.fail("unexpected download"))
    job.run()
    assert job.status()["phase"] == "invalid" and not files


def test_old_version_without_usable_content_only_triggers_update(tmp_path):
    (tmp_path / "install.id").write_text("a"*32)
    receipt = tmp_path / "companion.json"
    for version, digest in (("1.0.0", "20a0fef05b18c7ac30701933e43c00311a1076b21adc7deec86a5c0ef57cd543"),
                            ("1.0.1", "43d1f10528b3652db1b21deaa7f07a8ef3bc6c7a6315be0b5a21ff58311e5ae0")):
        receipt.write_text(json.dumps(dict(manifest=digest, product=protocol.PRODUCT, version=version),
                                      separators=(",", ":")))
        assert not companion.registered_version(tmp_path, tmp_path/"none")
        assert companion.registered_version(tmp_path, include_outdated=True) == version


def test_only_installed_products_contact_optional_feed(monkeypatch):
    called = []
    current = ""
    monkeypatch.setattr(companion, "registered_version", lambda **kw: current)
    monkeypatch.setattr(protocol, "fetch_release", lambda: called.append(True) or RELEASE)
    assert protocol.update_state() is None
    current = "1.0.2"
    assert protocol.update_state(local_only=True) == dict(phase="current", current=current)
    assert called == []
    assert protocol.update_state() == dict(phase="available", current=current, latest="1.0.3")
    current = "1.0.3"
    assert protocol.update_state()["phase"] == "current"
    current = "1.0.11"
    assert protocol.update_state()["phase"] == "current"
    def fail():
        raise requests.Timeout
    monkeypatch.setattr(protocol, "fetch_release", fail)
    assert protocol.update_state() == dict(phase="error", current=current)


def test_aurora_and_companion_finish_independently(monkeypatch):
    from time import monotonic
    from PySide6.QtCore import QCoreApplication
    import engine_updates
    app = QCoreApplication.instance() or QCoreApplication([])
    sent, attempts = [], []
    go, started = Event(), Event()
    def query(*, local_only):
        attempts.append(local_only)
        if not local_only:
            started.set()
            assert go.wait(5)
            return dict(current="1.0.2", latest="1.0.3", phase="available")
        return dict(current="1.0.3", phase="current")
    monkeypatch.setattr(protocol, "update_state", query)
    service = engine_updates.UpdateService(lambda event, **kw: sent.append(kw), app)
    service.check_companion()
    assert started.wait(5)
    service.check_companion()
    service.publish("available", latest="v2.0.0-beta.3")
    assert attempts == [False]
    go.set()
    def wait_for_result():
        deadline = monotonic()+5
        while service._companion_pending and monotonic() < deadline:
            app.processEvents()
        assert not service._companion_pending
    wait_for_result()
    assert sent[-1]["phase"] == sent[-1]["companion"]["phase"] == "available"
    service.publish("ready", latest="v2.0.0-beta.3", progress=100)
    assert sent[-1]["companion"]["latest"] == "1.0.3"
    previous = service._companion_ticket
    service.check_companion(local_only=True)
    wait_for_result()
    service._publish_companion(previous, {"phase":"error"})
    assert sent[-1]["companion"] == dict(current="1.0.3", phase="current")
    assert sent[-1]["phase"] == "ready" and sent[-1]["progress"] == 100
    service.cancel()
