"""A user-initiated install of the Companion build trusted by this version of Aurora."""
import hashlib
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from threading import Lock, Thread
from time import monotonic
from urllib.parse import urljoin, urlsplit

import requests

SETUP = "Calix-Companion-1.0.2-Setup-x64.exe"
URL = "https://github.com/luttechan/Calix/releases/download/companion-v1.0.2/" + SETUP
SIZE = 42700730
SHA256 = "6eae54a4c632dce0846c56c0fe6c298024252d194b40ed0e915a01eb9edf4a15"
HOSTS = {"github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com"}


class IntegrityError(Exception):
    pass


def download(path, report):
    # Do not accept a URL, filename, launch arguments or digest from the WebView.
    url = URL
    deadline = monotonic() + 600
    for _ in range(5):
        target = urlsplit(url)
        if target.scheme != "https" or target.netloc not in HOSTS:
            raise IntegrityError
        with requests.get(url, allow_redirects=False, stream=True, timeout=(12, 35),
                          headers={"Accept-Encoding": "identity"}) as reply:
            if reply.is_redirect:
                url = urljoin(url, reply.headers["Location"])
                continue
            if reply.status_code != 200:
                raise requests.RequestException()
            if reply.headers.get("Content-Length", str(SIZE)) != str(SIZE):
                raise IntegrityError
            count = 0
            with path.open("xb") as output:
                for chunk in reply.iter_content(chunk_size=256 * 1024):
                    if monotonic() > deadline:
                        raise requests.Timeout()
                    count += len(chunk)
                    if count > SIZE:
                        raise IntegrityError
                    output.write(chunk)
                    report("downloading", count)
            report("checking", count)
            with path.open("rb") as src:
                if count != SIZE or hashlib.file_digest(src, "sha256").hexdigest() != SHA256:
                    raise IntegrityError
            return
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
        self.current = {"phase": "idle", "received": 0, "total": SIZE}

    def report(self, phase, received=0):
        with self.lock:
            self.current = {"phase": phase, "received": received, "total": SIZE}

    def status(self, start=False):
        with self.lock:
            if start and not (self.worker and self.worker.is_alive()):
                self.current = dict(phase="downloading", received=0, total=SIZE)
                self.worker = Thread(target=self.run, name="companion-setup", daemon=False)
                self.worker.start()
            return self.current.copy()

    def run(self):
        try:
            with TemporaryDirectory(prefix="CalixCompanion-", ignore_cleanup_errors=True) as directory:
                setup = Path(directory).resolve() / SETUP
                download(setup, self.report)
                self.report("installing", SIZE)
                silent_install(setup)
            self.report("finished", SIZE)
        except IntegrityError:
            self.report("invalid")
        except requests.RequestException:
            self.report("network")
        except Exception:
            self.report("failed")


installation = Install()
