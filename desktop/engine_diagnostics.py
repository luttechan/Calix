"""Opt-in, bounded, memory-only Calix diagnostics."""

import logging
import threading
from collections import deque
from datetime import datetime
from urllib.parse import urlsplit
import time

from learning_calendar import __version__ as VERSION
from engine_logging import SecretSafeFormatter


class Diagnostics(logging.Handler):
    def __init__(self, *, trace_requests=False):
        super().__init__()
        self.trace_requests = trace_requests
        self._restore = None
        self.enabled = False
        self.started = time.monotonic()
        self.rows = deque(maxlen=600)
        self.sequence = 0
        self.lock_rows = threading.RLock()
        self.setFormatter(SecretSafeFormatter("%(message)s"))

    def set_enabled(self, enabled):
        with self.lock_rows:
            # Avoid importing requests during startup. An app lock and a
            # manual stop must both detach the optional diagnostic hook.
            if self.trace_requests and enabled is True and self._restore is None:
                self._restore = self.install_http_trace()
            elif enabled is not True and self._restore:
                self._restore()
                self._restore = None
            self.enabled = enabled is True
            self.rows.clear()
        return self.enabled

    def add(self, message, *, source="engine", level="info"):
        with self.lock_rows:
            if not self.enabled:
                return
            record = logging.LogRecord(
                "calix", logging.INFO, "", 0, str(message)[:4096], (), None
            )
            message = self.format(record)
            self.sequence += 1
            self.rows.append(
                dict(
                    id=self.sequence,
                    time=datetime.now().isoformat(timespec="seconds"),
                    message=message,
                    source=source,
                    level=level,
                )
            )

    def emit(self, record):
        if self.enabled:
            level = "error" if record.levelno >= logging.ERROR else "warn"
            self.add(self.format(record), level=level)

    def read(self, after=0):
        with self.lock_rows:
            return dict(
                enabled=self.enabled, rows=[r for r in self.rows if r["id"] > after]
            )

    def metrics(self):
        import psutil

        return dict(
            rss_mb=round(psutil.Process().memory_info().rss / 1048576, 2),
            uptime_seconds=round(time.monotonic() - self.started, 1),
        )

    def snapshot(self, api, busy):
        import platform
        import ssl

        return dict(
            schema=1,
            version=VERSION,
            python=platform.python_version(),
            platform=platform.system(),
            architecture=platform.machine(),
            openssl=ssl.OPENSSL_VERSION,
            metrics=self.metrics(),
            sync=dict(
                busy=bool(busy),
                courses=len(api.store.courses()),
                events=len(api.store.events()),
                last_sync=api.store.get_meta("last_sync"),
            ),
            logs=self.read(),
        )

    def install_http_trace(self):
        # One reversible wrapper for requests, including its worker threads.
        import requests

        original = requests.Session.send
        owner = self

        def send(session, request, **kwargs):
            if not owner.enabled:
                return original(session, request, **kwargs)
            url = urlsplit(request.url)
            # No URL path: account IDs and temporary download codes can be path segments.
            target = f"{request.method} {url.hostname}"
            owner.add("HTTP START " + target, source="sync")
            try:
                response = original(session, request, **kwargs)
            except Exception as error:
                owner.add(f"HTTP FAILED {target} {type(error).__name__}", source="sync", level="error")
                raise
            owner.add(f"HTTP RESPONSE {response.status_code} {target}", source="sync",
                      level="warn" if response.status_code >= 400 else "info")
            return response

        requests.Session.send = send

        def restore():
            if requests.Session.send is send:
                requests.Session.send = original
        return restore
