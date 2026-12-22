"""Narrow local bridge from Interpreter to Aurora's one FocusClock.

The only wire inputs are start, status and stop. No duration, points, path,
filename, document contents or document identifier are accepted by the engine.
The reader associates the returned session ID with its local document.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
import secrets
import sys


def library_path(profile: Path | None = None) -> Path:
    if profile is not None:
        return profile / "CalixInterpreter" / "library"
    return Path(os.environ["LOCALAPPDATA"]) / "io.github.luttechan.calix.interpreter" / "library"


def idle(code="ended", session="", elapsed=0):
    return dict(status=code, session=session, elapsed=elapsed, owned=False, mode="")


class StudyLink:
    def __init__(self, api, publish):
        self.api = api
        self.publish = publish
        self.clock = api.focus
        self.links = {}
        self.finished = {}
        self.original = None
        self.owner = ""

    def _reconcile(self):
        if self.clock is not self.api.focus:
            self.clock = self.api.focus
            self.links.clear()
            self.finished.clear()
            self.owner = ""
            self.original = None
        clock = self.clock
        clock.tick()
        for peer, session in list(self.links.items()):
            if session != clock.key:
                self.finished[peer] = idle(session=session)
                self.links.pop(peer)
        if self.owner and self.owner != clock.key:
            self.owner = ""
            self.original = None

    def _leave(self, peer):
        session = self.links.pop(peer, "")
        if not session:
            return self.finished.get(peer, idle())
        clock = self.clock
        result = idle(session=session, elapsed=int(clock.elapsed) if session == clock.key else 0)
        self.finished[peer] = result
        if self.owner == session == clock.key and not self.links:
            # Never clear a manual Pomodoro, even if the reader closes first.
            clock.command({"action": "reset"})
            (clock.mode, clock.preset, clock.activity, clock.course_id, clock.review) = self.original
            self.original = None
            self.owner = ""
            self.publish()
        return result

    def request(self, peer, action):
        from learning_calendar import practice
        if action not in ("start", "stop", "status"):
            return idle("invalid")
        self._reconcile()
        if action == "stop":
            return self._leave(peer)
        api, clock = self.api, self.clock
        if api.security.state()["locked"] or api.session_locked():
            return idle("locked")
        if action == "start" and peer not in self.links:
            if (practice.counting(api.store) or clock.napping or clock.phase != "focus"
                    or clock.anki_deck is not None or (clock.key and not clock.running)):
                return idle("busy")
            if not clock.running:
                if clock.elapsed or clock.round:
                    return idle("busy")
                saved = (clock.mode, clock.preset, clock.activity, clock.course_id, clock.review)
                # This temporary subject must not overwrite focus_config.
                clock.mode, clock.preset = "free", "personal"
                clock.activity, clock.course_id, clock.review = "문서 학습", 0, False
                try:
                    clock.command({"action": "start"})
                except Exception:
                    clock.mode, clock.preset, clock.activity, clock.course_id, clock.review = saved
                    raise
                self.owner, self.original = clock.key, saved
                self.publish()
            self.finished.pop(peer, None)
            self.links[peer] = clock.key
        if peer not in self.links:
            return self.finished.get(peer, idle())
        if clock.state()["finished"]:
            return self._leave(peer)
        return dict(status="running" if clock.running else "paused", session=clock.key,
                    elapsed=int(clock.elapsed), mode=clock.mode, owned=self.owner == clock.key)

    def detach(self, peer):
        try:
            self._reconcile()
            self._leave(peer)
        finally:
            self.finished.pop(peer, None)


class ReaderServer:
    """One private, user-scoped named pipe per active Aurora instance."""
    def __init__(self, api, publish, directory):
        from PySide6.QtNetwork import QLocalServer
        self.link = StudyLink(api, publish)
        self.clients = set()
        self.server = QLocalServer()
        self.server.setSocketOptions(QLocalServer.SocketOption.UserAccessOption)
        self.server.setMaxPendingConnections(8)
        self.server.newConnection.connect(self.accept)
        self.token = secrets.token_hex(32)
        self.path = directory / "aurora-link"
        directory.mkdir(exist_ok=True, parents=True)
        if not self.server.listen("CalixReader-" + self.token):
            raise OSError("Interpreter IPC unavailable")
        tmp = self.path.with_name(self.token + ".tmp")
        try:
            with tmp.open("x", encoding="ascii") as f:
                f.write(self.token)
            tmp.replace(self.path)
        except Exception:
            self.server.close()
            raise
        finally:
            tmp.unlink(missing_ok=True)

    def accept(self):
        while self.server.hasPendingConnections():
            peer = self.server.nextPendingConnection()
            if len(self.clients) >= 24:
                peer.abort()
                peer.deleteLater()
                continue
            self.clients.add(peer)
            peer.setReadBufferSize(512)
            peer.disconnected.connect(lambda p=peer: self.drop(p))
            peer.readyRead.connect(lambda p=peer: self.read(p))
            self.read(peer)

    def read(self, peer):
        while peer in self.clients and peer.canReadLine():
            if peer.bytesToWrite() > 2048:
                peer.abort()
                return
            action = bytes(peer.readLine(12))
            if action not in (b"start\n", b"status\n", b"stop\n"):
                peer.abort()
                return
            try:
                state = self.link.request(peer, action.strip().decode("ascii"))
            except Exception:
                state = idle("unavailable")
            peer.write(json.dumps(state, separators=(",", ":")).encode("ascii")+b"\n")
        if peer in self.clients and peer.bytesAvailable() > 12:
            peer.abort()

    def drop(self, peer):
        if peer not in self.clients:
            return
        self.clients.discard(peer)
        try:
            self.link.detach(peer)
        except Exception:
            pass
        peer.deleteLater()

    def close(self):
        self.server.close()
        for peer in list(self.clients):
            peer.abort()
            self.drop(peer)
        try:
            if self.path.read_text("ascii") == self.token:
                self.path.unlink()
        except OSError:
            pass


def listen(api, publish, profile=None):
    if sys.platform != "win32":
        return None
    try:
        from learning_calendar import cloud_workspace
        cloud_workspace.bind(api, profile)
        return ReaderServer(api, publish, api.reader_library)
    except (OSError, KeyError, ImportError, RuntimeError):
        # A read-only filesystem must not block ordinary study.
        return None
