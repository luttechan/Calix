"""A user-initiated install or update of a signed Calix Companion release."""
import hashlib
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from threading import Lock, Thread
import requests

from learning_calendar.companion import installation_folder, registered_version
from learning_calendar.companion_protocol import BASE, IntegrityError, fetch_release, stream, version_tuple


def download(path, report, release):
    url = f'{BASE}/download/v{release["version"]}/{release["name"]}'
    total = release["size"]
    count = 0
    with path.open("xb") as output:
        for chunk in stream(url, total, exact=True):
            output.write(chunk)
            count += len(chunk)
            report("downloading", count)
    report("checking", count)
    with path.open("rb") as src:
        if count != total or hashlib.file_digest(src, "sha256").hexdigest() != release["sha256"]:
            raise IntegrityError


def verify_install(release):
    root = installation_folder()
    if root is None or registered_version(root) != release["version"]:
        raise IntegrityError
    with (root / "content" / "companion.json").open("rb") as src:
        if hashlib.sha256(src.read(131073)).hexdigest() != release["content"]:
            raise IntegrityError


def silent_install(setup):
    if os.name != "nt":
        raise OSError("Windows required")
    subprocess.run([str(setup), "/S"], cwd=setup.parent, stdin=subprocess.DEVNULL,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                   creationflags=subprocess.CREATE_NO_WINDOW, check=True, shell=False)


class Install:
    def __init__(self):
        self.lock = Lock()
        self.worker = None
        self.current = {"phase": "idle", "received": 0, "total": 0}

    def report(self, phase, received=0):
        with self.lock:
            self.current = {"phase": phase, "received": received, "total": self.current["total"]}

    def status(self, start=False):
        with self.lock:
            if start and not (self.worker and self.worker.is_alive()):
                self.current = dict(phase="downloading", received=0, total=0)
                self.worker = Thread(target=self.run, name="companion-setup", daemon=False)
                self.worker.start()
            return self.current.copy()

    def run(self):
        try:
            release = fetch_release()
            current = registered_version(include_outdated=True)
            if current and version_tuple(current) > version_tuple(release["version"]):
                raise IntegrityError
            with self.lock:
                self.current["total"] = release["size"]
            with TemporaryDirectory(prefix="CalixCompanion-", ignore_cleanup_errors=True) as directory:
                setup = Path(directory).resolve() / release["name"]
                download(setup, self.report, release)
                self.report("installing", release["size"])
                silent_install(setup)
                verify_install(release)
            self.report("finished", release["size"])
        except IntegrityError:
            self.report("invalid")
        except requests.RequestException:
            self.report("network")
        except Exception:
            self.report("failed")


installation = Install()
