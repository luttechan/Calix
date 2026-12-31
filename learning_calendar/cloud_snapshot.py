"""Portable records only. Never sync a profile folder or a full recovery archive."""

import base64
import io
import json
import tempfile
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from . import cloud_cues, local_backup, cloud_portable, cloud_records
from .calix_cloud_client import CloudError, canonical, fingerprint

FIELDS = frozenset("""
schedule checklist practice planner focus_sessions focus_activities focus_rest focus_feeding
focus_petting focus_oath_baseline_seconds focus_stage focus_pet_appearance focus_goal
focus_growth_baseline focus_care_growth focus_room_growth_bonus focus_practice_anchor
focus_cheek_stress focus_watered_day focus_grape focus_comments focus_rest_alert
focus_count_sleep focus_subjects focus_tasks assistant_bonds orchard_memory_drawer
orchard_fusion assistant_homes assistant_home_names assistant_home_chest_seconds
assistant_home_chest_points
""".split())
STUDY = ("goal", "book", "quote", "block", "memo")
LINK = "calix_cloud_v1"
CACHE = "calix_cloud_ancestor_v1"
RETRY = "calix_cloud_inflight_v1"


from . import study_photos
from .avatar import validate_avatar
from .diary_crypto import app_bound_header, open_app_diary_key, wrap_diary_for_app, wipe

EXTRA = {"grades", "grade_scales", "grade_canvas_rosters", "journals", "vault", "avatar", "photos"}
NOTICE = "calixcloud-2026-12-v4"
EXTENDED = {
    "holiday_preferences",
    "holiday_overrides",
    "clock_scene",
    "exam_scene",
    "focus_config",
    "portable",
    "cues",
}
CONSENT = "calixcloud_privacy"


def consent(store):
    value = json.loads(store.get_meta(CONSENT) or "{}")
    return value if value.get("version") == NOTICE else {}


def capture(store, api=None, ui=None, cues=None, *, records_only=False):
    data = local_backup._personal_records(store, media=not records_only)
    records = {k: data[k] for k in FIELDS}
    for key in ("anki_chest_days", "orchard_stars", "focus_tier_credit", "focus_pet_pin", "genesis_reader_v1", "genesis_departed"):
        if data.get(key):
            records[key] = data[key]
    records["planner"] = {k: data["planner"][k] for k in STUDY}
    if api is None:
        return {"schema": 1, "records": records}
    if data.get("enrollment"):
        records["enrollment"] = data["enrollment"]
    include = consent(store).get("health") is True
    if include:
        records["planner"] = data["planner"]
    records.update({k: data[k] for k in ("grades", "grade_scales", "grade_canvas_rosters")})
    records.update(journals=[], vault=None)
    local_backup._append_diaries(records, api.folder)
    vault = records["vault"]
    if vault and app_bound_header(bytes.fromhex(vault["header"])):
        if api.security.key is None:
            raise CloudError("vault")
        # Transfer only the journal key inside the authenticated encrypted envelope.
        # A PC's app-lock key and password verifier never leave the device.
        secret = open_app_diary_key(api.security.key, bytes.fromhex(vault.pop("header")))
        try:
            vault["portable"] = secret.hex()
        finally:
            wipe(secret)
    records["avatar"] = "" if records_only else validate_avatar(api.settings.get("avatar", ""))
    records["photos"] = []
    from . import photo_transit as transit
    for entry in () if records_only else transit.select_album(study_photos.manifest(store.db),transit.local_ids(store.db)):
        photo, thumb = store.db.execute(
            "SELECT photo,thumb FROM study_photos WHERE id=?", (entry["id"],)
        ).fetchone()
        records["photos"].append(
            dict(entry, photo=base64.b64encode(photo).decode(), thumb=base64.b64encode(thumb).decode())
        )
    for k in ("clock_scene", "exam_scene", "focus_config"):
        records[k] = data.get(k)
    api.holidays.reload()
    records["holiday_overrides"] = sorted(api.holidays.overrides.values(), key=lambda e: e["day"])
    records["holiday_preferences"] = dict(
        catholic=api.holidays.catholic_enabled, klone_birthday=api.holidays.birthday_enabled
    )
    records["portable"] = cloud_portable.capture(api, {} if ui is None else ui)
    records["cues"] = {} if records_only else cloud_cues.validate({} if cues is None else cues)
    if records_only:
        records["transfer"] = cloud_records.capture(api, records)
    return {"schema": 3, "health": include, "records": records}


def with_local_extensions(remote, local):
    """Keep unsupported fields on this PC when taking a pre-transfer copy."""
    records = {**local["records"], **remote["records"]}
    if "focus_pet_pin" not in remote["records"]:
        records.pop("focus_pet_pin", None)
    # Old versions could not write planner notes or transfer the workspace.
    if "memo" not in records["planner"]:
        records["planner"] = dict(records["planner"], memo=local["records"]["planner"].get("memo", []))
    cloud_records.no_media(records)
    return {"schema": 3, "health": remote.get("health", False), "records": records}


def validated(snapshot, store, api=None):
    try:
        extended = snapshot.get("schema") == 3
        full = extended or snapshot.get("schema") == 2
        health = full and snapshot["health"]
        if full:
            if api is None or set(snapshot) != {"schema", "health", "records"} or type(health) is not bool:
                raise CloudError("schema")
            if health and not consent(store).get("health"):
                raise CloudError("health")
        elif set(snapshot) != {"schema", "records"} or snapshot["schema"] != 1:
            raise CloudError("schema")
        records = snapshot["records"]
        kinds = set(STUDY) | ({"day", "habit", "medicine"} if health else set())
        keys = (FIELDS | EXTRA if full else FIELDS) | (EXTENDED if extended else set())
        optional = {"anki_chest_days", "orchard_stars", "focus_tier_credit", "focus_pet_pin", "genesis_reader_v1", "genesis_departed"}
        if full:
            optional.add("enrollment")
        if extended:
            optional.add("transfer")
        if set(records) - optional != keys or set(records["planner"]) not in (kinds, kinds - {"memo"}):
            raise CloudError("schema")
        owner = store.get_meta("canvas_user_id")
        if owner and owner != records["schedule"]["owner"] and (
            records["schedule"]["owner"] or "transfer" not in records
        ):
            raise CloudError("owner")
        data = dict(
            records,
            format="Calix personal backup",
            version=7,
            journals=[],
            vault=None,
            holiday_overrides=[],
            planner=dict(records["planner"], day=[], medicine=[], habit=[]),
        )
        transfer = cloud_records.validate(data, records) if "transfer" in records else None
        if extended:
            data["holiday_overrides"] = records["holiday_overrides"]
            portable = cloud_portable.validate(data.pop("portable"))
            cloud_cues.validate(data.pop("cues"))
            if data["focus_config"] is None:
                data.pop("focus_config")
        items = []
        master = None
        if full:
            data["journals"] = records["journals"]
            if health:
                data["planner"] = records["planner"]
            validate_avatar(data.pop("avatar"))
            for item in data.pop("photos"):
                items.append(
                    dict(item, **{k: base64.b64decode(item[k], validate=True) for k in ("photo", "thumb")})
                )
            if items:
                study_photos.validate(items)
            if records["vault"] is not None:
                vault = dict(records["vault"])
                if "portable" in vault:
                    master = api.security.key
                    if master is None:
                        raise CloudError("vault")
                    secret = bytearray.fromhex(vault.pop("portable"))
                    try:
                        if len(secret) != 32 or "header" in vault:
                            raise CloudError("invalid")
                        vault["header"] = wrap_diary_for_app(master, secret).hex()
                    finally:
                        wipe(secret)
                data["vault"] = vault
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as archive:
            archive.writestr("calix.json", canonical(data))
        value = local_backup._read_bytes(buf.getvalue(), owner, cloud_key=master)
        if extended:
            value["portable"] = portable
        else:
            value.pop("holiday_overrides", None)
        if full:
            value["include_health"] = health
            if transfer is not None:
                value["transfer"] = transfer
            else:
                from . import photo_transit as transit
                value["study_photos"] = transit.preserve(store.db, items)
        else:
            value.pop("journals")
            value.pop("vault")
        return value
    except CloudError:
        raise
    except (KeyError, TypeError, ValueError, AttributeError, OverflowError, RecursionError):
        raise CloudError("invalid") from None


def blank(snapshot):
    records = snapshot["records"]
    if (
        cloud_records.has_content(records)
        or records["focus_sessions"]
        or records.get("anki_chest_days")
        or records.get("orchard_stars")
        or records.get("genesis_reader_v1") or records.get("genesis_departed")
        or records.get("enrollment")
        or records["schedule"]["events"]
        or records["schedule"]["timetable"]
        or any(records["planner"].values())
        or any(records["practice"].values())
    ):
        return False
    from .storage import Store
    from .checklist_store import ChecklistStore

    with tempfile.TemporaryDirectory() as folder:
        db = Store(Path(folder) / "blank.db")
        try:
            ChecklistStore(db)
            empty = capture(db)
            if "memo" not in records["planner"]:
                empty["records"]["planner"].pop("memo")
            # A newly initialized room uses the local calendar date.
            empty["records"]["assistant_homes"]["roll_day"] = snapshot["records"]["assistant_homes"][
                "roll_day"
            ]
            if snapshot["schema"] == 3:
                data = snapshot["records"]
                ext = data["portable"]
                if any(ext[k] for k in ("graduation", "events", "attendance", "changes")):
                    return False
                if (
                    data["cues"]
                    or data["holiday_overrides"]
                    or any(data["holiday_preferences"].values())
                    or data["focus_config"]
                ):
                    return False
                from .clock_style import export_scene

                if data["clock_scene"] != export_scene(db) or data["exam_scene"] != export_scene(
                    db, exam=True
                ):
                    return False
            if snapshot["schema"] in (2, 3):
                data = snapshot["records"]
                if any(data[k] for k in EXTRA):
                    return False
                if any(data["planner"].get(k) for k in ("day", "habit", "medicine")):
                    return False
                subset = {k: data[k] for k in FIELDS}
                subset["planner"] = {k: data["planner"][k] for k in STUDY if k in data["planner"]}
                return empty["records"] == subset
            return empty == snapshot
        finally:
            db.close()


def mark_synced(store, marker, *, _commit=True):
    """A successful check belongs to this profile, never to the shared snapshot."""
    stamp = datetime.now(timezone.utc).isoformat(timespec="milliseconds")
    store.set_meta(LINK, json.dumps({**marker, "syncedAt": stamp}), _commit=_commit)


def link(store, uid, rev, digest, remote, body=None, *, import_receipt=""):
    # Keep only the authenticated ciphertext, in the same profile as the marker.
    # Reuse the user's key. Never put plaintext diaries or audio in sync metadata.
    with store.db:
        mark_synced(store, dict(uid=uid, revision=rev, local=digest, remote=remote), _commit=False)
        if import_receipt:
            store.set_meta("calix_import_" + import_receipt, "1", _commit=False)
        if body is not None:
            store.set_meta(CACHE, body, _commit=False)
        else:
            store.db.execute("DELETE FROM meta WHERE key=?", (CACHE,))
        store.db.execute("DELETE FROM meta WHERE key=?", (RETRY,))


def prepare_merge(store, uid, key, revision, local, merged):
    """Remember the PC side of a pending merge, even across an app restart.

    A response can be lost after the server commits. On the next sync only
    accept this base if the *exact* combined revision really made it there.
    Bind it to that result and a separate purpose from server ciphertext.
    """
    from . import calix_cloud_client as client

    target = fingerprint(merged)
    source = client.encrypt(local, key, [uid, "merge-source", target], revision)
    store.set_meta(RETRY, json.dumps(dict(uid=uid, revision=revision, target=target, source=source)))


def reconcile(store, uid, key, local, remote, rev, *, direction=None, relinked=False):
    from . import cloud_merge, calix_cloud_client as client

    marker = json.loads(store.get_meta(LINK) or "{}")
    if marker and marker["uid"] != uid:
        raise CloudError("account")
    if not rev:
        if marker:
            raise CloudError("conflict")
        return "upload", local
    transfers = "transfer" in local["records"]
    if "transfer" in remote["records"] and not transfers:
        raise CloudError("schema")
    upgrading = transfers and "transfer" not in remote["records"]
    left, right = fingerprint(local), fingerprint(remote)
    if marker and (rev < marker["revision"] or (rev == marker["revision"] and right != marker["remote"])):
        raise CloudError("stale")
    if left == right:
        return "current", remote

    common = None
    receipt = json.loads(store.get_meta(RETRY) or "{}")
    if receipt and (receipt["uid"], receipt["revision"], receipt["target"]) == (uid, rev, right):
        common = client.decrypt(receipt["source"], key, [uid, "merge-source", right], rev)
        if fingerprint(common) == left:
            return "download", remote
    elif marker and not relinked:
        same_pc, same_server = left == marker["local"], right == marker["remote"]
        if same_pc and same_server:
            return "current", remote
        # A profile that appears to have completely reset is not authority
        # for a mass deletion. Still reconcile its remaining preferences.
        reset = (not same_pc and blank(local) and not blank(remote)) or (
            not same_server and blank(remote) and not blank(local)
        )
        if not reset:
            # A matching revision means only one side wrote. That is not
            # proof that its missing rows were deliberately deleted.
            from .cloud_deletions import needs_merge
            from .focus_timeline import missing_positions

            from .genesis import KEY, DEPARTURE

            def protect(target, other):
                if target.get("transfer", {}).get("finance") != other.get("transfer", {}).get("finance"):
                    return True
                if any(target.get(key) != other.get(key) for key in (KEY, DEPARTURE)):
                    return True
                return (needs_merge if transfers else missing_positions)(target, other)
            if same_server and not protect(local["records"], remote["records"]):
                return "upload", local
            loses_owner = local["records"]["schedule"]["owner"] and not remote["records"]["schedule"]["owner"]
            if (same_pc and not upgrading and not loses_owner and remote["schema"] == 3
                    and local["health"] == remote["health"]
                    and not protect(remote["records"], local["records"])):
                return "download", remote
            cipher = store.get_meta(CACHE)
            if cipher:
                common = client.decrypt(cipher, key, uid, marker["revision"])
                if fingerprint(common) != marker["remote"]:
                    raise CloudError("invalid")
    # The first sync on an existing PC has no baseline. A missing record on a
    # device is not evidence of deletion. Retain records from both devices.
    if transfers:
        # Keep the original wire fingerprint for stale/replay checks. Drop old
        # media before the first three-way reconciliation with a legacy PC.
        remote, common = cloud_records.project(remote), cloud_records.project(common)
        if common and marker.get("financeReset"):
            # A device with finance off never applied this server ledger. A
            # skipped revision is not a common ancestor after opting back in.
            common["records"].get("transfer", {}).pop("finance", None)
    merged = cloud_merge.merge(local, remote, common, direction=direction)
    if merged == remote:
        if transfers and "finance" in remote["records"].get("transfer", {}):
            from .cloud_finance import enabled
            if not enabled(store):
                visible = dict(remote["records"]["transfer"])
                visible.pop("finance")
                if dict(remote, records=dict(remote["records"], transfer=visible)) == local:
                    return "current", remote
        return "download", remote
    if merged == local:
        return "upload", local
    return "merge", merged


def plan(store, uid, local, remote, rev):
    baseline = json.loads(store.get_meta(LINK) or "{}")
    digest = fingerprint(local)
    if baseline and baseline["uid"] != uid:
        raise CloudError("account")
    if not rev:
        if baseline:
            raise CloudError("conflict")
        return "upload"
    remote_digest = fingerprint(remote)
    if baseline and (
        rev < baseline["revision"] or (rev == baseline["revision"] and remote_digest != baseline["remote"])
    ):
        raise CloudError("conflict")
    if baseline and local.get("schema") == 3 and remote.get("schema") < 3:
        # A newer client must never erase fields an older client cannot represent.
        if remote_digest != baseline["remote"]:
            raise CloudError("conflict")
        return "upload"
    if digest == remote_digest or (
        baseline and digest == baseline["local"] and remote_digest == baseline["remote"]
    ):
        link(store, uid, rev, digest, remote_digest)
        return "current"
    if not baseline:
        if not blank(local):
            raise CloudError("conflict")
        return "download"
    if remote_digest == baseline["remote"]:
        return "upload"
    if digest == baseline["local"]:
        return "download"
    raise CloudError("conflict")
