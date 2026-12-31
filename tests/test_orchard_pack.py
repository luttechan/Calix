from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile

import pytest

from desktop import engine_orchard_pack as packs
from learning_calendar import __version__


@pytest.fixture
def artwork(tmp_path):
    archive = tmp_path / "orchard.zip"
    with ZipFile(archive, "w") as bundle:
        bundle.writestr("orchard-clone-motion.png", b"new")
    spec = {"size": archive.stat().st_size, "sha256": sha256(archive.read_bytes()).hexdigest()}
    pack = packs.OrchardPack(tmp_path, True)
    previous = pack.root / ("a" * 64)
    previous.mkdir(parents=True)
    (previous / "orchard-clone-motion.png").write_bytes(b"old")
    (pack.root / "active").write_text(previous.name, encoding="ascii")
    scratch = pack.root / "download-test"
    scratch.mkdir()
    return pack, archive, scratch, spec, previous


@pytest.mark.parametrize("step", ["art", "active"])
@pytest.mark.parametrize("code", [5, 32, 33])
def test_install_waits_for_windows_handles(artwork, monkeypatch, step, code):
    pack, archive, scratch, spec, previous = artwork
    waits = []
    replace = Path.replace

    # Real Windows handles can outlive the two injected failures.
    injected = []
    failures = []

    def briefly_locked(source, target):
        if source.name == step and len(injected) < 2:
            injected.append(code)
            failures.append(code)
            assert (pack.root / "active").read_text() == previous.name
            assert (previous / "orchard-clone-motion.png").read_bytes() == b"old"
            error = PermissionError()
            error.winerror = code
            raise error
        try:
            return replace(source, target)
        except OSError as exc:
            failures.append(exc.winerror)
            raise

    real_sleep = packs.sleep

    def wait(delay):
        waits.append(delay)
        real_sleep(delay)

    monkeypatch.setattr(Path, "replace", briefly_locked)
    monkeypatch.setattr(packs, "sleep", wait)
    pack._install(archive, scratch, spec)
    assert injected == [code, code]
    assert len(waits) == len(failures)
    assert pack.status(spec)["installed"]
    assert (pack.root / spec["sha256"] / "orchard-clone-motion.png").read_bytes() == b"new"


@pytest.mark.parametrize("code", [32, 112])
def test_install_fails_without_deactivating_existing_art(artwork, monkeypatch, code):
    pack, archive, scratch, spec, previous = artwork
    waits = []
    replace = Path.replace

    def blocked(source, target):
        if source.name == "active":
            error = OSError()
            error.winerror = code
            raise error
        return replace(source, target)

    monkeypatch.setattr(Path, "replace", blocked)
    monkeypatch.setattr(packs, "sleep", waits.append)
    with pytest.raises(OSError):
        pack._install(archive, scratch, spec)
    if code == 32:
        assert 0 < sum(waits) < 2
    else:
        assert not waits
    assert not pack.status(spec)["installed"]
    assert (pack.root / "active").read_text() == previous.name
    assert (previous / "orchard-clone-motion.png").read_bytes() == b"old"


def test_install_does_not_retry_invalid_art(artwork, monkeypatch):
    pack, archive, scratch, spec, previous = artwork
    monkeypatch.setattr(packs, "sleep", lambda _: pytest.fail("unexpected retry"))
    with pytest.raises(ValueError, match="failed verification"):
        pack._install(archive, scratch, {**spec, "sha256": "0" * 64})
    assert (pack.root / "active").read_text() == previous.name
    assert not (scratch / "art").exists()


def test_close_during_download_preserves_installed_artwork(artwork, monkeypatch):
    import requests
    from threading import Event

    pack, archive, scratch, spec, previous = artwork
    first_written = Event()
    closed = Event()

    class Response:
        status_code = 200

        def __enter__(self):
            return self

        def __exit__(self, *_):
            closed.set()

        def raise_for_status(self):
            pass

        def iter_content(self, _):
            yield archive.read_bytes()[:24]
            first_written.set()
            assert pack._closing.wait(3)
            yield archive.read_bytes()[24:]

    monkeypatch.setattr(requests, "get", lambda *args, **kwargs: Response())
    pack.start({**spec, "version": __version__})
    assert first_written.wait(3)
    pack.close()
    pack.worker.join(2)
    assert closed.is_set()
    assert pack.status(spec) == dict(enabled=True, installed=False, busy=False, failed=False)
    assert (pack.root / "active").read_text() == previous.name
    assert set(pack.root.iterdir()) == {scratch, previous, pack.root / "active"}


def test_completed_download_verified_before_switch(artwork, monkeypatch):
    pack, archive, _, spec, previous = artwork

    def copy_archive(stream, _):
        stream.write(archive.read_bytes())

    monkeypatch.setattr(pack, "_download", copy_archive)
    pack.start(spec)
    pack.worker.join(3)
    assert pack.status(spec) == dict(enabled=True, installed=True, busy=False, failed=False)
    assert (pack.root / spec["sha256"] / "orchard-clone-motion.png").read_bytes() == b"new"
    assert not previous.exists()


def test_full_pack_supports_multiple_offline_profiles(tmp_path, monkeypatch):
    archive = tmp_path / "calix-orchard.zip"
    with ZipFile(archive, "w") as bundle:
        bundle.writestr("orchard.webp", b"scene")
    original = archive.read_bytes()
    spec = {"size": len(original), "sha256": sha256(original).hexdigest()}
    monkeypatch.setattr(packs.OrchardPack, "bundled", staticmethod(lambda: archive))
    requests = []

    def offline(self, output, manifest):
        requests.append(manifest)
        raise OSError("Offline")

    monkeypatch.setattr(packs.OrchardPack, "_download", offline)
    for name in ("first", "second"):
        profile = tmp_path / name
        profile.mkdir()
        pack = packs.OrchardPack(profile, False)
        assert pack.status(spec)["enabled"]
        pack.start(spec)
        pack.worker.join(10)
        assert pack.status(spec) == dict(enabled=True, installed=True, busy=False, failed=False)
        assert (pack.root / spec["sha256"] / "orchard.webp").read_bytes() == b"scene"
        pack.close()
        assert archive.read_bytes() == original
    assert not requests
