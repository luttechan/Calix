"""Local opt-in administrator credential for focus levels."""

from hashlib import scrypt
from pathlib import Path
from secrets import compare_digest, token_bytes
from time import monotonic

from .secure_db import atomic_write
from .secure_session import _protect

FILENAME = "focus-admin.dpapi"
SALT_BYTES = 16
DIGEST_BYTES = 32


def _derive(password, salt):
    return scrypt(password.encode(), salt=salt, n=2**16, r=8, p=1, dklen=DIGEST_BYTES, maxmem=128 * 1024 * 1024)


def provision(folder, password):
    if not isinstance(password, str) or not 10 <= len(password) <= 128:
        raise ValueError("Use an administrator password of 10–128 characters.")
    path = Path(folder) / FILENAME
    if path.exists():
        raise ValueError("An administrator password is already registered.")
    salt = token_bytes(SALT_BYTES)
    atomic_write(path, _protect(salt + _derive(password, salt)))


class FocusAdmin:
    def __init__(self, folder):
        self.path = Path(folder) / FILENAME
        self.failures = 0
        self.retry_at = 0.0

    def _verifier(self):
        try:
            with self.path.open("rb") as file:
                protected = file.read(1025)
            if not 0 < len(protected) <= 1024:
                return None
            verifier = _protect(protected, decrypt=True)
            if len(verifier) == SALT_BYTES + DIGEST_BYTES:
                return verifier
        except (OSError, RuntimeError, ValueError):
            pass
        return None

    def enabled(self):
        return self._verifier() is not None

    def require(self, password):
        verifier = self._verifier()
        if verifier is None:
            raise ValueError("Growth Administrator is unavailable on this device.")
        now = monotonic()
        if now < self.retry_at:
            raise ValueError("Wait before trying again.")
        salt, expected = verifier[:SALT_BYTES], verifier[SALT_BYTES:]
        if isinstance(password, str) and 10 <= len(password) <= 128 and compare_digest(_derive(password, salt), expected):
            self.failures = 0
            self.retry_at = 0.0
            return
        self.failures += 1
        self.retry_at = now + min(60, 2 ** min(6, self.failures - 1))
        raise ValueError("Incorrect administrator password.")
