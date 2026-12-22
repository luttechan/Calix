"""Private key envelopes for the existing CalixCloud v1 store.

Use the account-scoped, insert-only chunk RPC. These small, named records use
a separate namespace from the content-addressed parts of a snapshot. Never put
account key material in JWTs, user_metadata, a browser response or the save itself.
"""
import base64
import hashlib
import hmac
import secrets

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.argon2 import Argon2id

from . import calix_cloud_client as client
from .calix_cloud_client import CloudError

PREFIX = "calix-key-v1:"


def login_key(email, password):
    # Called only by the authentication worker, including before an email-link
    # signup completes. A fresh sign-in can also rewrap an existing vault key.
    scope = client.canonical(["calix-account-login-v1", client.PROJECT, email.strip().casefold()])
    material = Argon2id(salt=hashlib.sha256(scope).digest(), length=32, iterations=3,
                        lanes=4, memory_cost=65536).derive(password.encode("utf-8"))
    return base64.urlsafe_b64encode(material).decode("ascii").rstrip("=")


def _envelope(account, purpose):
    context = client.canonical(["calix-key-v1", client.PROJECT, account["uid"], purpose])
    master = client.key_bytes(account["seal"])
    # A slot is immutable. Each password has a distinct locator, so an old
    # device can neither replace a newer envelope nor rotate another device's key.
    slot = hmac.digest(master, b"slot\0" + context, "sha256").hex()
    cipher = AESGCM(hmac.digest(master, b"wrap\0" + context, "sha256"))
    return context, slot, cipher


def load(account, purpose="desktop"):
    if not account.get("seal"):
        return ""
    context, slot, cipher = _envelope(account, purpose)
    response = client.request("/rest/v1/rpc/calix_chunk", {"p_part": slot}, account["access"])
    if not isinstance(response, dict) or "body" not in response:
        raise CloudError("invalid")
    value = response["body"]
    if value is None:
        return ""
    try:
        if not isinstance(value, str) or not value.startswith(PREFIX) or len(value) > 128:
            raise ValueError()
        raw = base64.b64decode(value[len(PREFIX):], validate=True)
        if len(raw) != 60:
            raise ValueError()
        plain = cipher.decrypt(raw[:12], raw[12:], context)
        return base64.urlsafe_b64encode(plain).decode("ascii").rstrip("=")
    except (InvalidTag, ValueError):
        raise CloudError("invalid") from None


def publish(account, key, purpose="desktop", *, first=False):
    """Always use the server's winner when two fresh PCs start at revision zero."""
    context, slot, cipher = _envelope(account, purpose)
    nonce = secrets.token_bytes(12)
    blob = nonce + cipher.encrypt(nonce, client.key_bytes(key), context)
    value = PREFIX + base64.b64encode(blob).decode("ascii")
    saved = client.request("/rest/v1/rpc/calix_save_chunk", {"p_part": slot, "p_data": value},
                           account["access"])
    if type(saved) is not bool:
        raise CloudError("invalid")
    actual = load(account, purpose)
    if not actual or ((saved or not first) and not hmac.compare_digest(actual, key)):
        raise CloudError("stale")
    return actual


# A second immutable slot is used only when the user explicitly starts a
# new copy over an unreadable pre-account save. A failed CAS must not claim
# that save, and a late legacy login must not strand the acknowledged one.
MIGRATION = "desktop-migration-v1"


def upload_key(account, previous):
    if not previous or not account.get("seal") or load(account):
        raise CloudError("stale")
    return load(account, MIGRATION) or client.new_key()


def prepare_upload(account, previous, key, replacement=False):
    if not key or not account.get("seal"):
        raise CloudError("stale")
    boxed = load(account)
    if replacement:
        if not previous or boxed:
            raise CloudError("stale")
        publish(account, key, MIGRATION)
        if load(account):
            raise CloudError("stale")
        return
    if not boxed:
        boxed = publish(account, key)
    if not hmac.compare_digest(key, boxed) and not hmac.compare_digest(key, load(account, MIGRATION)):
        raise CloudError("stale")


def desktop_copy(account, head, saved="", *, link=True):
    """Authenticate the current revision in the network worker.

    Never use the presence of a staged envelope as proof of a successful
    switch. The actual committed ciphertext decides which envelope applies.
    Read-only cross-account previews cannot create envelopes.
    """
    revision = head["revision"]
    primary = load(account)
    if not revision:
        if not link or not account.get("seal"):
            raise CloudError("syncFirst")
        return primary or publish(account, saved or client.new_key(), first=True), None

    def read(key):
        return client.decrypt(head["body"], key, account["uid"], revision)

    if primary:
        try:
            return primary, read(primary)
        except CloudError as exc:
            if str(exc) != "key":
                raise
    staged = load(account, MIGRATION)
    if staged:
        try:
            snapshot = read(staged)
        except CloudError as exc:
            if str(exc) != "key":
                raise
        else:
            if not primary and link:
                publish(account, staged, first=True)
            return staged, snapshot
    if primary:
        raise CloudError("invalid")
    if not saved:
        raise CloudError("upgradeAccount")
    snapshot = read(saved)
    if link:
        publish(account, saved)
    return saved, snapshot


def resolve(account, head, saved="", purpose="desktop"):
    if purpose == "desktop":
        return desktop_copy(account, head, saved)[0]
    boxed = load(account, purpose)
    if boxed:
        if head["revision"] and saved and not hmac.compare_digest(saved, boxed):
            raise CloudError("stale")
        return boxed
    if head["revision"]:
        if not saved:
            raise CloudError("mobileKey")
        from . import vesper_cloud
        vesper_cloud.unseal(head, saved, account["uid"])
    return publish(account, saved or client.new_key(), purpose, first=not head["revision"])
