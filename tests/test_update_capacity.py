"""Release metadata, channel selection and the streamed installer limit."""

import hashlib
import json

import pytest

from learning_calendar.updates import (
    BETA_API, MAX_INSTALLER, RELEASES, TAGS_API, TAG_RELEASE_API,
    candidate_tags, parse_release, select_release, version_key,
)


BETA = "v1.10.2-beta.1"
STABLE = "v1.10.1"
BETA_SIZE = 236_039_340
OLD_LIMIT = 220 * 1024 * 1024


def release(tag, size):
    base = f"Calix-{tag.removeprefix('v')}"
    def asset(name, count):
        return dict(name=name, size=count, digest="sha256:" + "1" * 64,
                    browser_download_url=f"{RELEASES}/download/{tag}/{name}")
    return dict(tag_name=tag, draft=False, prerelease="-beta." in tag,
                html_url=f"{RELEASES}/tag/{tag}",
                assets=[asset(f"{base}-Lite-Setup-x64.exe", 165_185_636),
                        asset(f"{base}-Orchard.zip", 69_978_134),
                        asset(f"{base}-Setup-x64.exe", size)])


@pytest.fixture
def service(monkeypatch):
    from PySide6.QtCore import QCoreApplication
    import engine_updates

    app = QCoreApplication.instance() or QCoreApplication([])
    monkeypatch.setattr(engine_updates, "VERSION", "1.10.1")
    instance = engine_updates.UpdateService(lambda *_args, **_kwargs: None)
    instance.set_beta_enabled(True)
    requests = []
    monkeypatch.setattr(instance, "request", requests.append)
    yield instance, requests
    instance.cancel()
    assert app is QCoreApplication.instance()


def test_real_beta1_full_pack_keeps_priority_over_1101():
    beta = release(BETA, BETA_SIZE)
    stable = release(STABLE, 223_060_070)
    assert OLD_LIMIT < BETA_SIZE <= MAX_INSTALLER
    assert version_key(STABLE) < version_key(BETA) < version_key("v1.10.2")
    chosen = select_release([stable, beta], allow_beta=True)
    assert chosen.tag == BETA and chosen.size == BETA_SIZE
    assert chosen.installer_url == beta["assets"][-1]["browser_download_url"]
    assert candidate_tags([{"name": BETA}], [stable, beta], STABLE) == []
    with pytest.raises(ValueError):
        select_release(beta)
    assert select_release(stable).tag == STABLE


@pytest.mark.parametrize("automatic", [False, True])
@pytest.mark.parametrize("in_feed", [False, True])
def test_beta1_in_release_list_or_tag_fallback(service, automatic, in_feed):
    updater, requests = service
    beta = release(BETA, BETA_SIZE)
    feed = [release(STABLE, 223_060_070)]
    if in_feed:
        feed.append(beta)
    updater.check(automatic=automatic)
    def respond(value):
        updater.buffer.extend(json.dumps(value).encode())
        updater.check_reply(True)
    respond(feed)
    respond([{"name": BETA}])
    assert requests[:2] == [BETA_API, TAGS_API]
    if not in_feed:
        assert requests[-1] == TAG_RELEASE_API + BETA
        respond(beta)
    assert updater.state["phase"] == "available"
    assert updater.state["latest"] == BETA
    assert updater.release.size == BETA_SIZE


def test_equal_beta_never_prompts_for_itself(service, monkeypatch):
    import engine_updates
    updater, _ = service
    monkeypatch.setattr(engine_updates, "VERSION", BETA[1:])
    updater.show_release([release(BETA, BETA_SIZE)])
    assert updater.phase == "current"
    updater.show_release([release(BETA, BETA_SIZE), release("v1.10.2", BETA_SIZE)])
    assert updater.state["latest"] == "v1.10.2"


def test_oversized_installer_is_manual_only(service):
    updater, requests = service
    assert parse_release(release("v1.10.2", MAX_INSTALLER)).size == MAX_INSTALLER
    updater.show_release([release(STABLE, 223_060_070), release(BETA, MAX_INSTALLER + 1)])
    assert updater.phase == "manual" and updater.state["latest"] == BETA
    assert updater.release.url == f"{RELEASES}/tag/{BETA}"
    assert not updater.release.installer_url
    with pytest.raises(ValueError):
        updater.download()
    assert not requests


@pytest.mark.parametrize("size", [0, -1, 1.5, True, "236039340", None])
def test_invalid_size_is_not_a_download(size):
    with pytest.raises(ValueError):
        parse_release(release(BETA, size), allow_beta=True)


def test_stream_accepts_beta_beyond_the_previous_limit_and_rejects_extra_bytes(service, tmp_path, monkeypatch):
    from PySide6.QtCore import QObject
    import engine_updates
    updater, requests = service
    monkeypatch.setattr(engine_updates.tempfile, "mkdtemp", lambda **kw: str(tmp_path))
    updater.show_release([release(BETA, BETA_SIZE)])
    updater.download()
    assert requests[-1] == updater.release.installer_url
    class Reply(QObject):
        def attribute(self, _key):
            return 200
        def readAll(self):
            return b"a"
        def abort(self):
            pass
    updater.reply = Reply()
    updater.received = OLD_LIMIT
    updater.read()
    assert updater.phase == "downloading" and updater.received == OLD_LIMIT + 1
    assert updater.hash.digest() == hashlib.sha256(b"a").digest()
    updater.received = BETA_SIZE
    updater.read()
    assert updater.phase == "error" and updater.installer is None and updater.partial is None


@pytest.mark.parametrize("failure", ["directory", "open"])
def test_download_destination_failure_can_retry(service, tmp_path, monkeypatch, failure):
    from pathlib import Path
    import engine_updates

    updater, requests = service
    updater.show_release([release(BETA, BETA_SIZE)])
    tempdir = tmp_path / "update"

    def allocate(**kwargs):
        tempdir.mkdir()
        return str(tempdir)

    def reject(*args, **kwargs):
        raise OSError("QA: no space for installer")

    monkeypatch.setattr(engine_updates.tempfile, "mkdtemp", allocate)
    with monkeypatch.context() as fault:
        if failure == "directory":
            fault.setattr(engine_updates.tempfile, "mkdtemp", reject)
        else:
            fault.setattr(Path, "open", reject)
        updater.download()
    assert updater.phase == "error"
    assert updater.state["latest"] == BETA
    assert updater.state["message"] == "설치 파일을 저장하지 못했습니다."
    assert updater.file is None and updater.partial is None and updater.installer is None
    assert not tempdir.exists() and not requests
    updater.download()
    assert updater.phase == "downloading" and requests == [updater.release.installer_url]
    updater.stop()
    assert not tempdir.exists() and updater.phase == "available"


@pytest.mark.parametrize("disk_error", [True, False])
def test_final_write_failure_is_distinct_from_invalid_installer(service, tmp_path, monkeypatch, disk_error):
    from PySide6.QtCore import QObject
    from PySide6.QtNetwork import QNetworkReply
    import engine_updates

    updater, requests = service
    folder = tmp_path / "download"
    folder.mkdir()
    monkeypatch.setattr(engine_updates.tempfile, "mkdtemp", lambda **_kwargs: str(folder))
    updater.show_release([release(BETA, BETA_SIZE)])
    updater.download()

    class Reply(QObject):
        def readAll(self):
            return b"not an installer"

        def attribute(self, _key):
            return 200

        def error(self):
            return QNetworkReply.NetworkError.NoError

        def abort(self):
            pass

    def reject(_fd):
        raise OSError("QA: no space for installer")

    updater.reply = Reply()
    with monkeypatch.context() as fault:
        if disk_error:
            fault.setattr(engine_updates.os, "fsync", reject)
        updater.finished()
    assert updater.phase == "error" and updater.state["latest"] == BETA
    assert updater.state["message"] == (
        "설치 파일을 저장하지 못했습니다." if disk_error else "설치 파일 검증에 실패했습니다."
    )
    assert updater.installer is None and updater.file is None and updater.partial is None
    assert not folder.exists()
