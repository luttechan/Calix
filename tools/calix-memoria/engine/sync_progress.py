"""Observe only the current Anki window's sync lifecycle. No network or account IO."""
from __future__ import annotations

import secrets
import time


def last_sync(col):
    # Anki's ls column stores the last collection sync in epoch milliseconds.
    stamp = col.db.scalar("select ls from col")
    return {"lastSync": stamp} if type(stamp) is int and 0 < stamp < 8_640_000_000_000_000 else {}


class SyncProgress:
    """One ticket per explicit handoff. Anki also calls did_finish on failure."""

    def __init__(self):
        self.ticket = None
        self.started_at = 0
        self.finished = False
        self.media_started = False
        self.media_done_at = None
        self.media_result = None
        self.pending = False
        self.login = False
        self.terminal = None

    def begin(self):
        # A sync started by Anki itself can precede the link connection on launch.
        if not self.pending:
            self.__init__()
        self.pending = self.login = False
        self.started_at = int(time.time() * 1000)

    def finish(self):
        if self.started_at:
            self.finished = True

    def media_changed(self, running):
        if not self.started_at or self.terminal:
            return
        if running and not self.finished:
            self.media_started = True
        elif not running and self.media_started:
            self.media_done_at = time.monotonic()

    def media_result_received(self, result):
        if self.media_started and self.media_done_at is not None and not self.media_result:
            self.media_result = result

    def claim(self, since=None):
        # Reuse a cold launch's auto-sync, even if it finished while opening.
        recent = type(since) is int and 0 < since <= self.started_at
        if self.ticket and (self.pending or (self.started_at and not self.finished)):
            return False
        if not recent:
            self.__init__()
            self.pending = True
        self.ticket = secrets.token_hex(16)
        return self.pending

    def status(self, *, busy=False, running=False):
        if self.terminal:
            return self.terminal
        if self.pending:
            if self.login and not busy:
                self.terminal = "cancelled"
                self.pending = False
                return self.terminal
            return "login" if self.login else "syncing"
        if not self.finished:
            return "syncing"
        if running:
            return "media"
        if not self.media_started:
            self.terminal = "check"
        elif not self.media_result:
            # The progress hook is dispatched just after the stop event.
            if self.media_done_at is None or time.monotonic() - self.media_done_at < 3:
                return "media"
            self.terminal = "check"
        elif busy and self.media_result == "complete":
            return "syncing"
        else:
            self.terminal = self.media_result
        return self.terminal
