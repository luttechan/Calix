"""Read-only import from a separately authenticated Calix account."""
from learning_calendar import account_keys, cloud_merge, cloud_snapshot as snap
from learning_calendar import calix_cloud_client as client
from learning_calendar.calix_cloud_client import CloudError, fingerprint


def verify(email, password, expected=None):
    try:
        account = client.authenticate(email.strip(), password)
    except CloudError as exc:
        if str(exc) in ("login", "email", "expired", "confirm"):
            raise CloudError("verifyAccount") from None
        raise
    if (not account or email.strip().casefold() != account["email"].casefold()
            or (expected is not None and account["uid"] != expected)):
        raise CloudError("verifyAccount")
    return account


def _drop(session, current):
    if session and session["access"] != current.get("access"):
        try:
            client.request("/auth/v1/logout?scope=local", {}, session["access"])
        except CloudError:
            pass


def read_both(account, password, source_email, source_password, saved):
    if source_email.strip().casefold() == account["email"].casefold():
        raise CloudError("sameAccount")
    proof = donor = None
    try:
        proof = verify(account["email"], password, account["uid"])
        donor = verify(source_email, source_password)
        if donor["uid"] == proof["uid"]:
            raise CloudError("sameAccount")
        source = client.head(donor["access"])
        if not source["revision"]:
            raise CloudError("noSource")
        try:
            _, snapshot = account_keys.desktop_copy(donor, source, link=False)
        except CloudError as error:
            if str(error) == "upgradeAccount":
                raise CloudError("sourceUpgrade") from None
            raise
        dest = client.head(proof["access"])
        try:
            matched, current = account_keys.desktop_copy(proof, dest, saved, link=False)
        except CloudError as error:
            if str(error) == "upgradeAccount":
                raise CloudError("syncFirst") from None
            raise
        return dict(head=dest, import_source=dict(snapshot=snapshot, email=donor["email"],
                     revision=source["revision"], receipt=fingerprint([donor["uid"], source["body"]])),
                     verified_seal=proof["seal"], sync_key=matched, snapshot=current)
    finally:
        _drop(donor, account)
        _drop(proof, account)


def summary(value):
    r = value["records"]
    return dict(sessions=len(r["focus_sessions"]), items=len(r["assistant_homes"]["owned"]),
                journals=len(r.get("journals", [])) + len((r.get("vault") or {}).get("entries", [])),
                events=len(r["schedule"]["events"]) + len(r.get("portable", {}).get("events", [])),
                research=len(r.get("transfer", {}).get("research", [])), patterns=sum(r["orchard_fusion"]["stock"].values()),
                tickets=r["assistant_home_names"]["tickets"], boxes=r["assistant_homes"]["boxes"])


def combine(api, base, source, local):
    value = source["snapshot"]
    snap.validated(value, api.store, api)
    if value["schema"] != 3 or base["schema"] != 3:
        raise CloudError("sourceUpgrade")
    if "transfer" in base["records"]:
        value = snap.cloud_records.project(value)
        # A separate account has no authority to delete the current user's records.
        if "transfer" in value["records"]:
            value["records"]["transfer"] = dict(value["records"]["transfer"])
            value["records"]["transfer"].pop("removed", None)
            # Ledger consent applies only to devices signed into the same account.
            value["records"]["transfer"].pop("finance", None)
    elif "transfer" in value["records"]:
        raise CloudError("schema")
    if (api.store.get_meta("calix_import_" + source["receipt"])
            or source["receipt"] in base["records"].get("transfer", {}).get("imports", [])):
        raise CloudError("alreadyImported")
    if value["health"] and not local["health"]:
        raise CloudError("health")
    # Current account wins display conflicts. Never attribute one school's
    # records to a different enrolled student.
    if base.get("health") and not value["health"]:
        from copy import deepcopy
        value = deepcopy(value)
        value["health"] = True
        value["records"]["planner"].update(day=[], medicine=[], habit=[])
    target = cloud_merge.merge(value, base)
    target["health"] = local["health"]
    for name in ("avatar", "clock_scene", "exam_scene", "focus_config"):
        target["records"][name] = base["records"][name]
    for name in ("settings", "browser", "graduation"):
        target["records"]["portable"][name] = base["records"]["portable"][name]
    if target == base:
        raise CloudError("alreadyImported")
    if "transfer" in target["records"]:
        transfer = target["records"]["transfer"]
        transfer["imports"] = sorted(set(transfer["imports"]) | {source["receipt"]})
    snap.validated(target, api.store, api)
    return target, dict(email=source["email"], revision=source["revision"],
                        before=summary(base), incoming=summary(value), after=summary(target))
