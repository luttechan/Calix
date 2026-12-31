"""Signed, non-executable Companion release data. Never accepts a caller-supplied key."""
import json
import re

PRODUCT = "Calix Companion"
BASE = "https://github.com/luttechan/Calix-Companion/releases"
FEED = BASE + "/latest/download/Calix-Companion.json"
PUBLIC_KEY = bytes.fromhex(
    "049c423cadf6157d24ded1a2a3343827e92835eca23dc9b835d7f635e74c05d617"
    "7277f683fbc33e4149cc8549a6e05eb047bb54365a72c568994a42ea722e68db"
)
DIGEST = re.compile(r"[a-f0-9]{64}")
STABLE = re.compile(r"(?:0|[1-9][0-9]{0,4})(?:\.(?:0|[1-9][0-9]{0,4})){2}")


class IntegrityError(ValueError):
    pass


def version_tuple(value):
    if not isinstance(value, str) or not STABLE.fullmatch(value):
        raise IntegrityError("Invalid Companion release number")
    return tuple(map(int, value.split(".")))


def verify(raw, kind):
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import ec, utils
    try:
        if len(raw) > (131072 if kind == "content" else 4096):
            raise IntegrityError
        envelope = json.loads(raw)
        data = envelope["signed"].encode("ascii")
        sig = bytes.fromhex(envelope["signature"])
        if len(sig) != 64:
            raise IntegrityError
        key = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), PUBLIC_KEY)
        key.verify(utils.encode_dss_signature(int.from_bytes(sig[:32], "big"),
                                              int.from_bytes(sig[32:], "big")), data, ec.ECDSA(hashes.SHA256()))
        doc = json.loads(data)
        if (doc["kind"] != kind or doc["schema"] != 1 or doc["product"] != PRODUCT
                or version_tuple(doc["version"]) < (1, 0, 3)):
            raise IntegrityError
        if kind == "installer":
            if (doc["name"] != f'Calix-Companion-{doc["version"]}-Setup-x64.exe'
                    or type(doc["size"]) is not int or not 0 < doc["size"] <= 2_147_483_647
                    or not DIGEST.fullmatch(doc["sha256"]) or not DIGEST.fullmatch(doc["content"])):
                raise IntegrityError
        elif kind != "content" or not isinstance(doc["files"], dict) or not doc["files"]:
            raise IntegrityError
        return doc
    except (KeyError, TypeError, AttributeError, InvalidSignature, ValueError, RecursionError):
        raise IntegrityError("Invalid Companion release data") from None

# The update window and the installer share the same fixed release feed.
# Neither takes a URL, command, version or key from the WebView.
def stream(url, limit, *, exact=False):
    from time import monotonic
    from urllib.parse import urljoin, urlsplit
    import requests

    hosts = {"github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com"}
    deadline = monotonic() + (600 if exact else 35)
    for _ in range(5):
        target = urlsplit(url)
        if target.scheme != "https" or target.netloc not in hosts:
            raise IntegrityError
        with requests.get(url, allow_redirects=False, stream=True,
                          timeout=(10, 35 if exact else 12),
                          headers={"Accept-Encoding": "identity"}) as reply:
            if reply.is_redirect:
                url = urljoin(url, reply.headers["Location"])
                continue
            if reply.status_code != 200:
                raise requests.RequestException()
            header = reply.headers.get("Content-Length")
            if header is not None and (not header.isdecimal() or len(header) > 16 or
                                       int(header) > limit or (exact and int(header) != limit)):
                raise IntegrityError
            received = 0
            for chunk in reply.iter_content(chunk_size=min(limit + 1, 256 * 1024)):
                if monotonic() > deadline:
                    raise requests.Timeout()
                received += len(chunk)
                if received > limit:
                    raise IntegrityError
                yield chunk
            if exact and received != limit:
                raise IntegrityError
            return
    raise IntegrityError


def fetch_release():
    return verify(b"".join(stream(FEED, 4096)), "installer")


def update_state(*, local_only=False):
    """A missing or removed Companion never triggers a network request."""
    from .companion import registered_version
    current = registered_version(include_outdated=True)
    if not current:
        return None
    if local_only:
        return dict(current=current, phase="current")
    try:
        latest = fetch_release()["version"]
        if version_tuple(latest) > version_tuple(current):
            return dict(current=current, latest=latest, phase="available")
        return dict(current=current, phase="current")
    except Exception:
        # A broken/offline optional feed cannot affect Aurora's own update.
        return dict(current=current, phase="error")
