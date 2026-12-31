"""Nonblocking update operations with UI state supplied to React."""

import hashlib
import json
import os
import tempfile
from pathlib import Path
from threading import Thread
from PySide6.QtCore import QObject, QTimer, QUrl, Signal, Slot
from PySide6.QtNetwork import QNetworkAccessManager, QNetworkRequest, QNetworkReply
from learning_calendar import __version__ as VERSION
from learning_calendar.updates import (
    BETA_API,
    LATEST_API,
    TAGS_API,
    TAG_RELEASE_API,
    candidate_tags,
    parse_release,
    select_release,
    trusted_download,
    version_key,
    MAX_INSTALLER,
)


class UpdateService(QObject):
    _companion_result = Signal(int, object)

    def __init__(self, notify, parent=None):
        super().__init__(parent)
        self.notify = notify
        self.companion = None
        self._companion_ticket = 0
        self._companion_pending = False
        self._companion_result.connect(self._publish_companion)
        self.manager = QNetworkAccessManager(self)
        self.reply = None
        self.release = None
        self.buffer = bytearray()
        self.file = None
        self.partial = None
        self.installer = None
        self.received = 0
        self.redirects = 0
        self.automatic = False
        self.beta_enabled = False
        self.check_stage = "releases"
        self.release_rows = []
        self.tags = []
        self.expected_tag = None
        self.phase = "idle"
        self.state = dict(phase="idle", current=VERSION, message="")
        self.timer = QTimer(self)
        self.timer.setSingleShot(True)
        self.timer.setInterval(20000)
        self.timer.timeout.connect(self.request_timeout)

    def publish(self, phase, message="", **extra):
        self.phase = phase
        self.state = dict(
            phase=phase,
            current=VERSION,
            message=message,
            automatic=self.automatic,
            **({"companion": self.companion} if self.companion else {}),
            **extra
        )
        self.notify("update-state", **self.state)

    @Slot(int, object)
    def _publish_companion(self, ticket, result):
        if ticket != self._companion_ticket:
            return
        self._companion_pending = False
        if self.companion == result:
            return
        self.companion = result
        self.state = dict(self.state)
        if result:
            self.state["companion"] = result
        else:
            self.state.pop("companion", None)
        self.notify("update-state", **self.state)

    def check_companion(self, *, local_only=False):
        if self._companion_pending and not local_only:
            return
        self._companion_ticket += 1
        ticket = self._companion_ticket
        self._companion_pending = True
        if not local_only and self.companion:
            self.companion = dict(phase="checking", current=self.companion["current"])
            self.state = dict(self.state, companion=self.companion)
            self.notify("update-state", **self.state)

        def check_optional_product():
            from learning_calendar.companion_protocol import update_state
            try:
                result = update_state(local_only=local_only)
            except (OSError, ValueError):
                result = None
            try:
                self._companion_result.emit(ticket, result)
            except RuntimeError:
                pass  # The window has already closed.

        Thread(target=check_optional_product, name="companion-update", daemon=True).start()

    def request(self, url):
        request = QNetworkRequest(QUrl(url))
        request.setAttribute(
            QNetworkRequest.Attribute.RedirectPolicyAttribute,
            QNetworkRequest.RedirectPolicy.ManualRedirectPolicy,
        )
        request.setRawHeader(b"User-Agent", ("Calix/" + VERSION).encode())
        if self.phase == "checking":
            request.setAttribute(QNetworkRequest.Attribute.CacheLoadControlAttribute, QNetworkRequest.CacheLoadControl.AlwaysNetwork)
            request.setRawHeader(b"Cache-Control", b"no-cache")
        request.setRawHeader(
            b"Accept",
            (
                b"application/vnd.github+json"
                if self.phase == "checking"
                else b"application/octet-stream"
            ),
        )
        timeout = 8000 if self.phase == "checking" and self.automatic else 20000
        request.setTransferTimeout(timeout)
        self.reply = self.manager.get(request)
        self.reply.setReadBufferSize(256 * 1024)
        self.reply.readyRead.connect(self.read)
        self.reply.finished.connect(self.finished)
        self.timer.start(timeout)

    def set_beta_enabled(self, enabled):
        if self.beta_enabled == enabled:
            return
        self.beta_enabled = enabled
        self.cancel()
        self.release = None
        self.publish("idle")

    def check(self, automatic=False):
        if self.phase in ("downloading", "ready"):
            return
        self.cancel()
        self.release = None
        self.automatic = automatic
        self.buffer.clear()
        self.check_stage = "releases"
        self.publish("checking", "업데이트 확인 중")
        self.request(BETA_API if self.beta_enabled else LATEST_API)

    def download(self):
        if self.phase in ("downloading", "ready"):
            return
        if (
            not self.release
            or not self.release.installer_url
            or (self.release.prerelease and not self.beta_enabled)
            or version_key(self.release.tag) <= version_key(VERSION)
        ):
            raise ValueError("업데이트를 먼저 확인하세요.")
        self.cancel()
        try:
            directory = Path(tempfile.mkdtemp(prefix="Calix-update-"))
            self.partial = directory / "setup.part"
            self.file = self.partial.open("xb", buffering=0)
        except OSError:
            self.cancel()
            self.publish("error", "설치 파일을 저장하지 못했습니다.", latest=self.release.tag)
            return
        self.hash = hashlib.sha256()
        self.received = 0
        self.redirects = 0
        self.publish("downloading", "다운로드 중", progress=0, latest=self.release.tag)
        self.request(self.release.installer_url)

    def read(self):
        if not self.reply:
            return
        self.timer.start()
        if (
            self.reply.attribute(QNetworkRequest.Attribute.HttpStatusCodeAttribute)
            != 200
        ):
            self.reply.readAll()
            return
        data = bytes(self.reply.readAll())
        if self.phase == "checking":
            if len(self.buffer) + len(data) > 2 * 1024 * 1024:
                self.fail("릴리즈 정보가 너무 큽니다.")
            else:
                self.buffer.extend(data)
            return
        self.received += len(data)
        if self.received > min(MAX_INSTALLER, self.release.size):
            self.fail("설치 파일 크기가 일치하지 않습니다.")
            return
        try:
            if self.file.write(data) != len(data):
                raise OSError("Incomplete update write")
        except OSError:
            self.fail("설치 파일을 저장하지 못했습니다.")
            return
        self.hash.update(data)
        progress = int(self.received * 100 / self.release.size)
        if progress == self.state.get("progress"):
            return
        self.publish(
            "downloading",
            "다운로드 중",
            progress=progress,
            latest=self.release.tag,
        )

    def release_reply(self):
        self.timer.stop()
        reply, self.reply = self.reply, None
        if reply:
            reply.blockSignals(True)
            reply.abort()
            reply.deleteLater()

    def finished(self):
        reply = self.reply
        if not reply:
            return
        self.read()
        if self.reply is not reply:
            return
        status = reply.attribute(QNetworkRequest.Attribute.HttpStatusCodeAttribute)
        redirect = reply.attribute(QNetworkRequest.Attribute.RedirectionTargetAttribute)
        if (
            self.phase == "downloading"
            and status in (301, 302, 303, 307, 308)
            and redirect
        ):
            target = reply.url().resolved(redirect).toString()
            self.redirects += 1
            self.release_reply()
            if self.redirects > 5 or not trusted_download(target):
                self.fail("다운로드 주소를 확인할 수 없습니다.")
            else:
                self.request(target)
            return
        error = reply.error()
        self.release_reply()
        connected = status == 200 and error == QNetworkReply.NetworkError.NoError
        if self.phase == "checking":
            self.check_reply(connected)
            return
        if not connected:
            self.fail("업데이트 서버에 연결하지 못했습니다.")
            return
        try:
            self.file.flush()
            os.fsync(self.file.fileno())
            self.file.close()
            self.file = None
            if (
                self.received != self.release.size
                or self.hash.hexdigest() != self.release.digest
            ):
                raise ValueError()
            path = self.partial.with_name("Calix-Setup.exe")
            self.partial.replace(path)
            self.partial = None
            self.installer = (str(path), self.release.digest)
        except OSError:
            self.fail("설치 파일을 저장하지 못했습니다.")
            return
        except ValueError:
            self.fail("설치 파일 검증에 실패했습니다.")
            return
        self.publish("ready", "설치 준비 완료", latest=self.release.tag, progress=100)

    def request_timeout(self):
        if self.phase == "checking" and self.beta_enabled and self.check_stage != "releases":
            self.release_reply()
            self.finish_beta_check()
        else:
            self.fail("연결 시간 초과")

    def check_reply(self, connected):
        try:
            value = json.loads(self.buffer) if connected else None
        except (ValueError, TypeError):
            value = None
        finally:
            self.buffer.clear()
        if not self.beta_enabled:
            if not connected:
                self.fail("업데이트 서버에 연결하지 못했습니다.")
                return
            self.show_release(value)
            return
        if self.check_stage == "releases":
            self.release_rows = value if isinstance(value, list) else []
            self.check_stage = "tags"
            self.request(TAGS_API)
        elif self.check_stage == "tags":
            self.tags = candidate_tags(value, self.release_rows, VERSION)
            self.check_next_tag()
        else:
            if isinstance(value, dict) and value.get("tag_name") == self.expected_tag:
                try:
                    parse_release(value, allow_beta=True)
                except ValueError:
                    pass
                else:
                    self.release_rows = [row for row in self.release_rows
                                         if not isinstance(row, dict) or row.get("tag_name") != self.expected_tag]
                    self.release_rows.append(value)
            self.check_next_tag()

    def check_next_tag(self):
        if self.tags:
            self.check_stage = "tag"
            self.expected_tag = self.tags.pop(0)
            self.request(TAG_RELEASE_API + self.expected_tag)
        else:
            self.finish_beta_check()

    def finish_beta_check(self):
        releases, self.release_rows = self.release_rows, []
        self.tags.clear()
        self.expected_tag = None
        self.show_release(releases)

    def show_release(self, value):
        try:
            self.release = select_release(value, allow_beta=self.beta_enabled)
        except (ValueError, TypeError):
            self.fail("릴리즈 정보를 확인할 수 없습니다.")
            return
        if version_key(self.release.tag) <= version_key(VERSION):
            self.publish("current", "최신 버전 사용 중")
        elif self.release.installer_url:
            self.publish("available", "업데이트 가능", latest=self.release.tag)
        else:
            self.publish("manual", "새 버전 출시", latest=self.release.tag)

    def fail(self, message):
        latest = self.release.tag if self.phase == "downloading" and self.release else None
        self.cancel()
        self.publish("error", message, **({"latest": latest} if latest else {}))

    def stop(self):
        if self.phase != "downloading":
            return
        self.cancel()
        self.publish("available", "업데이트 가능", latest=self.release.tag)

    def cancel(self, keep_installer=False):
        self.release_reply()
        self.release_rows.clear()
        self.tags.clear()
        self.expected_tag = None
        if self.file:
            try:
                self.file.close()
            except OSError:
                pass
            self.file = None
        paths = [self.partial]
        self.partial = None
        if self.installer and not keep_installer:
            paths.append(Path(self.installer[0]))
            self.installer = None
        for path in paths:
            if path:
                try:
                    path.unlink(missing_ok=True)
                    path.parent.rmdir()
                except OSError:
                    pass
