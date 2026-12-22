"""Local account routing. The original folder always belongs to its first owner.

Never swap the live SQLite files. The next desktop process opens its own
folder and WebView data directory. The pointer contains no email or token.
"""
import json
import re
import time
from pathlib import Path

from learning_calendar import calix_cloud_client as client, cloud_snapshot as snap
from learning_calendar import secure_db, secure_session
from learning_calendar.calix_cloud_client import CloudError

ACTIVE = "account-active"
PROFILES = "account-profiles"
PRIMARY = "primary"
OWNER = "account-owner"


def account_id(uid):
    return client.fingerprint(["calix-profile-v1", client.PROJECT, uid])


def _tag(path, default=""):
    if path.is_symlink():
        raise CloudError("local")
    if not path.exists():
        return default
    tag = path.read_text(encoding="ascii")
    if not re.fullmatch("[0-9a-f]{64}", tag) and not (path.name == ACTIVE and tag == PRIMARY):
        raise CloudError("local")
    return tag


def _directory(root, name):
    if name == PRIMARY:
        return root
    if not re.fullmatch("[0-9a-f]{64}", name):
        raise CloudError("local")
    parent = root / PROFILES
    folder = parent / name
    if (parent.is_symlink() or folder.is_symlink() or
            folder.resolve() != root.resolve() / PROFILES / name):
        raise CloudError("local")
    return folder


def current(root):
    tag = _tag(root / ACTIVE, PRIMARY)
    folder = _directory(root, tag)
    # A missing active profile is an error, never an instruction to start over.
    if tag != PRIMARY and (not folder.is_dir() or _tag(folder / OWNER) != tag):
        raise CloudError("local")
    return folder


def owner(api):
    marker = json.loads(api.store.get_meta(snap.LINK) or "{}")
    recorded = account_id(marker["uid"]) if marker else ""
    folder = _tag(api.folder / OWNER)
    if folder and recorded and recorded != folder:
        raise CloudError("profileConflict")
    return recorded or folder


def claim(api, uid):
    tag = account_id(uid)
    if owner(api) not in ("", tag):
        raise CloudError("account")
    path = api.folder / OWNER
    if not path.exists():
        secure_db.atomic_write(path, tag.encode("ascii"))


def target(api, uid):
    tag = account_id(uid)
    own = owner(api)
    if own == tag:
        return api.folder
    root = api.device_folder
    if _tag(root / OWNER) == tag:
        return root
    other = _directory(root, tag)
    if other.is_dir() and _tag(other / OWNER) != tag:
        raise CloudError("local")
    if not own and not other.exists() and api.folder == root:
        return root
    return other


def needs_switch(api, uid):
    return target(api, uid) != api.folder


def select(api, account):
    """Publish the pointer last. An interrupted switch leaves the old profile intact."""
    uid = account["uid"]
    identity = account_id(uid)
    dest = target(api, uid)
    if dest == api.folder or current(api.device_folder) != api.folder:
        raise CloudError("stale")
    if api.folder == api.device_folder and not (api.folder / OWNER).exists():
        original = owner(api)
        if original:
            secure_db.atomic_write(api.folder / OWNER, original.encode("ascii"))
    tag = PRIMARY if dest == api.device_folder else identity
    if not dest.exists():
        dest.mkdir(parents=True, exist_ok=False)
        secure_db.atomic_write(dest / OWNER, identity.encode("ascii"))
    if _tag(dest / OWNER) != identity:
        raise CloudError("stale")
    packet = dict(project=client.PROJECT, target=identity, expires=time.time()+900,
                  account={k:account[k] for k in ("uid","email","refresh","seal") if account.get(k)})
    handoff = dest / "account-switch.dpapi"
    if handoff.is_symlink():
        raise CloudError("local")
    raw = client.canonical(packet)
    secure_session.save_session(handoff, raw)
    if secure_session.load_session(handoff) != raw:
        raise CloudError("local")
    secure_db.atomic_write(api.device_folder / ACTIVE, tag.encode("ascii"))
    api.profile_restart = True


def incoming(api):
    path = api.folder / "account-switch.dpapi"
    if not path.is_file():
        return None
    item = json.loads(secure_session.load_session(path) or b"{}")
    if item.get("expires", 0) < time.time():
        path.unlink(missing_ok=True)
        return None
    record = item["account"]
    if (item["project"] != client.PROJECT or item["target"] != account_id(record["uid"]) or
            needs_switch(api, record["uid"])):
        raise CloudError("stale")
    return record
