"""Calix Account. Only the engine thread touches SQLite or applies a sync plan."""

import json
import secrets
import threading
from learning_calendar import vesper_cloud as mobile, photo_transit as transit
import time
from datetime import datetime

from learning_calendar import calix_cloud_client as client, cloud_snapshot as snap
from learning_calendar import secure_session, practice, local_backup
from learning_calendar.calix_cloud_client import CloudError, fingerprint


class Cloud:
    def __init__(self, api):
        self.store = api.store
        self.path = api.folder / "calix-cloud.dpapi"
        self.account = {}
        self.pending = self.job = self.latest = None
        self.signup_pending = None  # (address, PKCE verifier, monotonic start), never persisted
        self.key = ""
        self.recovery = ""
        self.mobile = None
        self.photos = None
        self.automatic = False
        self.ui = {}
        self.stage = None
        self.clips = {}
        self.verified_until = 0
        try:
            record = json.loads(secure_session.load_session(self.path) or b"{}")
            if record.get("database") == self.store.path.name and record.get("project") == client.PROJECT:
                self.account = record["account"]
                self.key = record.get("key", "")
        except (KeyError, TypeError, ValueError, AttributeError):
            self.account = {}

    def save(self):
        record = dict(
            database=self.store.path.name,
            project=client.PROJECT,
            key=self.key,
            account={k: self.account[k] for k in ("uid", "refresh", "email")},
        )
        secure_session.save_session(self.path, client.canonical(record))

    def status(self, state="ready", **extra):
        return dict(state=state, email=self.account.get("email", ""), **extra)

    def launch(self, action, *args):
        # Network jobs keep no reference to the API or to a database connection.
        account = self.account.copy()
        result = {}

        def run():
            nonlocal account
            try:
                if action in ("signup", "resendEmail"):
                    verifier = client.new_email_verifier()
                    if action == "signup":
                        result["session"] = client.authenticate(*args, register=True, verifier=verifier)
                    else:
                        client.resend_signup(*args, verifier=verifier)
                    if not result.get("session"):
                        result["signup_pending"] = (args[0], verifier, time.monotonic())
                    return
                if action == "login":
                    result["session"] = client.authenticate(*args)
                    return
                if action == "emailReturn":
                    result["session"] = client.exchange_signup(*args)
                    return
                if action == "confirmEmail":
                    client.verify_signup(*args)
                    return
                if account.get("expires", 0) < time.time() + 60:
                    updated = client.authenticate(refresh=account["refresh"])
                    if updated["uid"] != account["uid"]:
                        raise CloudError("account")
                    result["session"] = account = updated
                if action == "photo":
                    task, payload, *decode = args
                    result["task"] = task
                    parcel = transit.request(task, payload, account["access"])
                    if task == "get" and parcel is not None:
                        # Decode and resize on the worker. A corrupt photo must not block later deliveries.
                        try:
                            parcel = transit.prepare(*decode, parcel)
                        except ValueError as error:
                            parcel = CloudError(str(error) if isinstance(error, CloudError) else "photoData")
                    result["parcel"] = parcel
                elif action == "mobileRead":
                    result["deleted"]=[]
                    for parcel in args[1]:
                        try:
                            if not transit.request("ack",parcel,account["access"]):continue
                        except CloudError:break
                        result["deleted"].append(parcel)
                    if args and args[0] is True:
                        result["anki"] = mobile.mobile_decks()
                    result["mobile_packet"] = client.request("/rest/v1/rpc/calix_mobile_read", {}, account["access"])
                elif action == "mobileWrite":
                    revision, body = args
                    written = client.request("/rest/v1/rpc/calix_mobile_write",
                        {"p_expected":revision,"p_side":"aurora","p_body":body}, account["access"])
                    if type(written) is not int or written != revision + 1:
                        raise CloudError("stale")
                    result["revision"] = written
                elif action == "check":
                    result["head"] = client.head(account["access"])
                elif action == "upload":
                    result["head"] = client.append(account["access"], *args)
                elif action == "logout":
                    client.request("/auth/v1/logout?scope=local", {}, account["access"])
            except CloudError as exc:
                result["error"] = str(exc)
            except Exception:
                result["error"] = "network"

        thread = threading.Thread(target=run, daemon=True, name="calix-account")
        self.job = (thread, action, result)
        thread.start()
        return self.status("busy")

    def finish(self, api):
        thread, action, result = self.job
        if thread.is_alive():
            return self.status("busy")
        self.job = None
        if action == "logout":
            return self.status("ready", error="offlineLogout" if result.get("error") else "")
        if result.get("signup_pending"):
            self.signup_pending = result["signup_pending"]
        if result.get("session"):
            previous, self.account = self.account, result["session"]
            try:
                self.save()
            except Exception:
                self.account = previous
                raise
            self.signup_pending = None
        if result.get("error"):
            delivery,self.photos=self.photos,None
            if (action=="photo" and result.get("task")=="put" and delivery and delivery.get("sent")
                    and result["error"]!="expired" and delivery["uid"]==self.account.get("uid")
                    and delivery["context"]==transit.planner.context(api.store)):
                return self.status("photoPartial",error=result["error"],photoCount=delivery["sent"],
                                   photoWaiting=delivery["total"]-delivery["sent"])
            if action=="photo" and result.get("task")=="ack" and result["error"] in ("network","rate"):
                result["error"]="photoPending"
            self.mobile = None
            if action == "upload":
                pending, self.pending = self.pending, None
                # Only a remote compare-and-swap race is safe to retry
                # automatically. Never retry a lock or an edited local profile.
                if (
                    self.automatic
                    and result["error"] == "stale"
                    and pending
                    and pending.get("rev")
                    and not pending.get("interrupted")
                ):
                    self.guard(api)
                    return self.status(error="stale", retry=True, backup=self.recovery)
            if result["error"] == "expired":
                self.clear_preview()
                self.account = {}
                self.key = ""
                self.path.unlink(missing_ok=True)
            raise CloudError(result["error"])
        if action == "confirmEmail":
            self.signup_pending = None
            return self.status("emailVerified")
        if action == "emailReturn":
            return self.status("signedIn")
        if action in ("signup", "login", "resendEmail"):
            return self.mail_status()
        if action=="photo":return self.photo_finish(api,result["task"],result["parcel"])
        if action in ("mobileRead", "mobileWrite"):
            self.guard(api)
            context, self.mobile = self.mobile, None
            if not context or context["uid"] != self.account["uid"]:
                raise CloudError("stale")
            uid, key = context["uid"], context["key"]
            if action == "mobileWrite":
                return self.status("mobileSaved", revision=result["revision"], mobileKey=key,
                    mobileStyle=context.get("closet",{}), mobileQR=mobile.qr(key), mobileConflicts=context["conflicts"], mobileBytes=context["bytes"])
            for parcel in result.get("deleted",[]):
                transit.forget(api.store,parcel["p_channel"],parcel["p_id"],parcel["p_digest"])
            packet = result["mobile_packet"]
            revision = packet["revision"]
            if type(revision) is not int or revision < 0:
                raise CloudError("invalid")
            incoming = None
            if revision:
                incoming = mobile.unseal(packet, key, uid)
                if incoming["workspace"] != mobile.wire.workspace_id(api.store):
                    raise CloudError("account")
            secure_session.save_session(context["path"], key.encode())
            if secure_session.load_session(context["path"]) != key.encode():
                raise CloudError("local")
            conflicts = incoming["snapshot"]["conflicts"] if revision and packet["side"]=="aurora" else []
            if revision and packet["side"] == "vesper":
                conflicts = mobile.accept(api, incoming, revision, uid, positions=context.get("positions",False))
                context["closet"]=mobile.stage_styles(api,incoming,context["display"],conflicts)
            outgoing = mobile.capture(api,context["display"],conflicts,positions=context.get("positions",False))
            outgoing["acknowledged"] = mobile.receipt(incoming,packet.get("side"))
            if "anki" in result:
                outgoing["extra"]["ankiReview"] = result["anki"]
            body = mobile.seal(outgoing,key,uid,"aurora",revision+1)
            context.update(conflicts=len(conflicts),bytes=len(body))
            self.mobile = context
            return self.launch("mobileWrite",revision,body)
        self.latest = result["head"]
        if action == "upload":
            pending, self.pending = self.pending, None
            if not pending or pending.get("interrupted"):
                raise CloudError("stale")
            if pending["mode"] == "merge":
                # The server acknowledged the combined revision. Require a fresh
                # PC digest (including IndexedDB) before committing it locally.
                self.guard(api)
                pending.update(
                    mode="download",
                    merged=True,
                    rev=self.latest["revision"],
                    token=secrets.token_urlsafe(24),
                    expires=time.monotonic() + 600,
                )
                self.pending = pending
                return self.status(
                    "download",
                    token=pending["token"],
                    revision=pending["rev"],
                    media=self.media(pending["remote"]),
                    sizes=pending["sizes"],
                )
            snap.link(
                api.store,
                self.account["uid"],
                self.latest["revision"],
                pending["digest"],
                pending["digest"],
                self.latest["body"],
            )
            return self.status(
                "uploaded",
                revision=self.latest["revision"],
                backup=self.recovery,
                sizes=pending["sizes"],
                savedAt=self.latest.get("savedAt"),
            )
        return self.preview(api)

    def photo_begin(self,api,p):
        """A photo never enters the normal Vesper or desktop backup packet."""
        self.guard(api)
        if p.get("context")!=transit.planner.context(api.store):raise CloudError("stale")
        uid=self.account["uid"]
        path,key=mobile.binding(api,uid)
        if not path.exists() or secure_session.load_session(path)!=key.encode():raise CloudError("photoPair")
        channel,secret=transit.scope(uid,mobile.wire.workspace_id(api.store),key)
        self.pending=self.latest=None
        self.photos=dict(uid=uid,channel=channel,secret=secret,context=p["context"],queue=[],received=0,refused=0)
        if p.get("mode")=="send":
            ids=p.get("ids",[p.get("id")])
            if (not isinstance(ids,list) or not 1<=len(ids)<=transit.album.PER_DAY or
                    not all(isinstance(x,str) and len(x)==32 for x in ids) or len(set(ids))!=len(ids)):
                self.photos=None
                raise CloudError("stale")
            day=transit.planner._day(p.get("day"))
            present={r[0] for r in api.store.db.execute("SELECT id FROM study_photos WHERE day=?",(day,))}
            if not set(ids)<=present:
                self.photos=None
                raise CloudError("stale")
            self.photos.update(day=day,queue=ids.copy(),sent=0,total=len(ids))
            return self._next_photo(api,self.photos)
        if p.get("mode")!="receive":raise CloudError("invalid")
        return self.launch("photo","list",{"p_channel":channel})

    def _next_photo(self,api,c):
        # Validate the current day and read only one attachment at a time.
        self.photos=None
        self.guard(api)
        package=transit.outbound(api.store,c["channel"],c["secret"],c["day"],c["queue"].pop(0))
        self.photos=c
        return self.launch("photo","put",package)

    def photo_finish(self,api,task,value):
        c,self.photos=self.photos,None
        if (not c or c["uid"]!=self.account.get("uid") or
                c["context"]!=transit.planner.context(api.store)):raise CloudError("stale")
        if task=="put":
            c["sent"]+=1
            if not c["queue"]:return self.status("photoSent",photoCount=c["sent"])
            try:return self._next_photo(api,c)
            except CloudError as error:
                return self.status("photoPartial",photoCount=c["sent"],
                                   photoWaiting=c["total"]-c["sent"],error=str(error))
        channel=c["channel"]
        def call(name,args):
            self.photos=c
            decode = (channel, c["secret"], c["current"].copy()) if name == "get" else ()
            return self.launch("photo", name, dict(p_channel=channel,**args), *decode)
        if task=="ack" and value is False:
            self.guard(api)
            item=c["current"]
            if c.get("refetch")==item["id"]:raise CloudError("photoPending")
            c["refetch"]=item["id"]
            return call("get",dict(p_id=item["id"],p_sender=transit.PEER))
        if task=="ack":
            transit.forget(api.store,channel,c["current"]["id"],c.pop("digest"))
            c["received"]+=1
        self.guard(api)
        if task=="list":
            c["queue"]=transit.pending(value)
            # Retry committed deliveries first, even if the last HTTP response was lost.
            sent=transit.history(api.store.db,channel)
            listed={row["id"] for row in c["queue"]}
            for ident,digest in sent.items():
                if ident not in listed:transit.forget(api.store,channel,ident,digest)
            c["queue"].sort(key=lambda row:row["id"] not in sent)
        elif task=="get" and value is not None:
            item=c["current"]
            try:
                if isinstance(value, CloudError):
                    raise value
                digest = transit.receive(api.store, channel, item, value)
                c["digest"]=digest
                return call("ack",dict(p_id=item["id"],p_sender=transit.PEER,p_digest=digest))
            except (ValueError,CloudError) as failed:
                c["refused"]+=1
                c["why"]=str(failed) if isinstance(failed,CloudError) else "photoData"
        if c["queue"]:
            item=c["current"]=c["queue"].pop(0)
            seen=transit.history(api.store.db,channel).get(item["id"])
            if seen:
                c["digest"]=seen
                return call("ack",dict(p_id=item["id"],p_sender=transit.PEER,p_digest=seen))
            return call("get",dict(p_id=item["id"],p_sender=transit.PEER))
        return self.status("photoSaved",photoCount=c["received"],photoWaiting=c["refused"],error=c.get("why",""))

    def lock_prompt(self, api, rejected=False):
        state = api.security.state()
        return self.status("localAuth", credentialMode=state["credential_mode"],
                           retryAfter=state["retry_after"], rejected=rejected)

    def authorize(self, api, password):
        # A challenge is not an incorrect attempt. Never send a PC credential
        # to the network worker or reuse it as the account password.
        if api.security.material and password:
            try:
                api.dispatch("security.verify", {"password": password})
            except ValueError:
                self.verified_until = 0
                return self.lock_prompt(api, rejected=True)
            self.verified_until = time.monotonic() + 300
        self.guard(api)
        return None

    def guard(self, api):
        if api.security.material and self.verified_until < time.monotonic():
            raise CloudError("protected")
        try:
            api.security.require("timetable.read")
            api.security.require("grades.read")
        except ValueError:
            raise CloudError("scopes") from None
        if (api.focus.has_unfinished_session() or getattr(api.focus, "_anki_checkpoint", None)
                or practice.has_active(api.store) or api.vesper_transfer):
            raise CloudError("active")

    @staticmethod
    def media(snapshot):
        if snapshot["schema"] == 3:
            return {
                slot: dict(name=item["name"], count=len(item["parts"]))
                for slot, item in snapshot["records"]["cues"].items()
            }
        return None

    def preview(self, api, entered=""):
        self.guard(api)
        self.pending = None
        uid, rev = self.account["uid"], self.latest["revision"]
        marker = json.loads(api.store.get_meta(snap.LINK) or "{}")
        if marker and marker["uid"] != uid:
            raise CloudError("account")
        local = snap.capture(api.store, api, self.ui, self.clips)
        remote = None
        key = entered or self.key
        if rev:
            if not key:
                return self.status("unlock")
            remote = client.decrypt(self.latest["body"], key, uid, rev)
            snap.validated(remote, api.store, api)
            self.key = key
            self.save()
        snap.validated(local, api.store, api)
        if self.automatic:
            mode, target = snap.reconcile(api.store, uid, key, local, remote, rev)
            if mode == "merge":
                # Linked records, per-day photo limits and references must remain
                # valid before uploading anything or replacing any local data.
                snap.validated(target, api.store, api)
        else:
            # Preserve the check/confirm contract for clients without merge support.
            mode = snap.plan(api.store, uid, local, remote, rev)
            target = remote if mode == "download" else local
        if mode == "current":
            if (
                not marker
                or marker["revision"] != rev
                or marker["local"] != fingerprint(local)
                or not api.store.get_meta(snap.CACHE)
                or api.store.get_meta(snap.RETRY)
            ):
                snap.link(api.store, uid, rev, fingerprint(local), fingerprint(remote), self.latest["body"])
            self.clips = {}
            return self.status(
                mode, revision=rev, savedAt=self.latest["savedAt"], sizes=client.measure(local)
            )
        sizes = client.measure(target)
        if not sizes["fits"]:
            return self.status(error="size", sizes=sizes)
        if not rev:
            key = client.new_key()
        token = secrets.token_urlsafe(24)
        self.pending = dict(
            token=token,
            digest=fingerprint(local),
            mode=mode,
            rev=rev,
            key=key,
            remote=target if mode != "upload" else None,
            sizes=sizes,
            uid=uid,
            marker=api.store.get_meta(snap.LINK),
            expires=time.monotonic() + 600,
        )
        # WebView swaps the IndexedDB audio clips immediately before apply.
        # Save the original clips on disk before exposing a download token.
        media = self.media(target) if mode == "download" else None
        if self.automatic and media is not None and (media or self.clips):
            self.backup_before_sync(api, self.pending, local)
        self.clips = {}
        return self.status(
            mode,
            media=media,
            sizes=sizes,
            token=token,
            revision=rev,
            savedAt=self.latest.get("savedAt"),
            recoveryKey=key if not rev else "",
            sessions=len(target["records"]["focus_sessions"]),
        )

    def backup_before_sync(self, api, pending, local):
        recovery = pending.get("backup")
        if recovery and recovery.is_file() and recovery.stat().st_size:
            if pending["mode"] == "upload" or recovery.with_suffix(".profile.dpapi").is_file():
                return
        path = api.folder / ("recovery-" + datetime.now().strftime("%Y%m%d-%H%M%S-%f") + ".calix")
        api.dispatch("backup.export", {"path": str(path)})
        if not path.is_file() or not path.stat().st_size:
            raise CloudError("local")
        if fingerprint(snap.capture(api.store, api, self.ui, self.clips)) != pending["digest"]:
            raise CloudError("stale")
        self.recovery = str(path)
        if pending["mode"] != "upload":
            # The standard .calix archive omits browser options and LMS history.
            extra = dict(
                avatar=api.settings.get("avatar", ""),
                portable=local["records"]["portable"],
                cues=local["records"]["cues"],
            )
            sidecar = path.with_suffix(".profile.dpapi")
            raw = client.canonical(extra)
            secure_session.save_session(sidecar, raw)
            if secure_session.load_session(sidecar) != raw:
                raise CloudError("local")
        pending["backup"] = path

    def apply(self, api, p):
        self.guard(api)
        pending = self.pending
        if not pending or p.get("token") != pending["token"] or pending["expires"] < time.monotonic():
            raise CloudError("stale")
        rev, key, uid = pending["rev"], pending["key"], self.account["uid"]
        if not rev and p.get("confirm") != key[-6:]:
            raise CloudError("key")
        local = snap.capture(api.store, api, self.ui, self.clips)
        if (
            uid != pending["uid"]
            or api.store.get_meta(snap.LINK) != pending["marker"]
            or fingerprint(local) != pending["digest"]
        ):
            raise CloudError("stale")
        upload = pending["mode"] in ("upload", "merge")
        if upload:
            target = pending["remote"] if pending["mode"] == "merge" else local
            if target.get("records",{}).get("photos"):
                target["records"]["photos"]=transit.select_album(target["records"]["photos"],transit.local_ids(api.store.db))
            blob = client.encrypt(target, key, uid, rev + 1)
        else:
            value = snap.validated(pending["remote"], api.store, api)
        if not rev or pending["mode"] != "upload":
            self.backup_before_sync(api, pending, local)
        if upload:
            if pending["mode"] == "merge":
                snap.prepare_merge(api.store, uid, key, rev + 1, local, target)
            self.key = key
            self.save()
            return self.launch("upload", rev, blob)
        self.pending = None
        from learning_calendar.focus import FocusClock
        from learning_calendar.preferences import write_settings

        avatar = pending["remote"]["records"].get("avatar", api.settings.get("avatar", ""))
        previous_settings = api.settings
        portable = value.get("portable", {})
        updated = dict(api.settings, avatar=avatar, **portable.get("settings", {}))
        restored_ui = portable.get("browser", self.ui)
        # A vault might have been unlocked again during the network round
        # trip. Never keep the previous key active after replacing its header.
        if api.vault:
            api.vault.close()
            api.vault = None
        api.focus.close()
        try:
            if updated != api.settings:
                write_settings(api.settings_path, updated)
                api.settings = updated
            local_backup.restore_backup(value, api.store, api.folder, cloud=True)
        except Exception:
            if api.settings is not previous_settings:
                write_settings(api.settings_path, previous_settings)
                api.settings = previous_settings
            raise
        finally:
            api.focus = FocusClock(
                lambda: api.store, session_locked=api.session_locked, sleep_clock=api.sleep_clock
            )
        api.holidays.reload()
        self.ui = restored_ui
        self.clips = pending["remote"]["records"].get("cues", self.clips)
        snap.link(
            api.store,
            uid,
            rev,
            fingerprint(snap.capture(api.store, api, self.ui, self.clips)),
            fingerprint(pending["remote"]),
            self.latest["body"],
        )
        self.clips = {}
        return self.status(
            "downloaded",
            revision=rev,
            backup=self.recovery,
            display=self.ui,
            merged=pending.get("merged", False),
            sizes=pending["sizes"],
            savedAt=self.latest.get("savedAt"),
        )

    def mail_status(self):
        if not self.signup_pending or self.account:
            return self.status()
        email, _, started = self.signup_pending
        delay = max(0, 60_000 - int(1000 * (time.monotonic() - started)))
        return self.status("verify", pendingEmail=email, resendAfter=delay)

    def cancel_mail(self):
        self.signup_pending = None
        # Discard late responses after cancellation or locking, even if the
        # HTTP worker already returned a session while the UI was unmounted.
        if self.job and self.job[1] in ("signup", "resendEmail", "emailReturn", "confirmEmail", "login"):
            self.job = None

    def clear_preview(self):
        self.cancel_mail()
        self.mobile = None
        self.verified_until = 0
        self.stage = None
        self.clips = {}
        self.ui = {}
        self.latest = None
        # After a lock, reconcile a completed server write on the next explicit sync.
        if self.job and self.job[1] == "upload" and self.pending:
            self.pending = {"interrupted": True}
        else:
            self.pending = None

    def dispatch(self, api, action, p):
        if self.stage and self.stage[1] < time.monotonic():
            self.stage = None
        if not self.job and self.pending and self.pending.get("expires", 0) < time.monotonic():
            self.pending = None
        try:
            consent = snap.consent(api.store)
            if action == "privacy":
                return dict(
                    version=snap.NOTICE,
                    answered=bool(consent),
                    allowed=bool(consent.get("allowed")),
                    health=bool(consent.get("health")),
                )
            if action == "consent":
                if self.job or p.get("version") != snap.NOTICE or type(p.get("allowed")) is not bool:
                    raise CloudError("stale")
                allow = p["allowed"]
                if allow and (p.get("transfer") is not True or p.get("age") is not True):
                    raise CloudError("consent")
                self.clear_preview()
                if not allow or (consent.get("health") and p.get("health") is not True):
                    with api.store.db:
                        api.store.db.execute("DELETE FROM meta WHERE key IN (?,?)", (snap.CACHE, snap.RETRY))
                if not allow:
                    self.path.unlink(missing_ok=True)
                    self.account, self.key = {}, ""
                self.latest = self.pending = None
                data = dict(
                    version=snap.NOTICE,
                    allowed=allow,
                    transfer=allow,
                    age=allow,
                    health=allow and p.get("health") is True,
                    at=datetime.now().astimezone().isoformat(),
                )
                api.store.set_meta(snap.CONSENT, json.dumps(data))
                return self.status("saved")
            if not consent.get("allowed"):
                return self.status("disabled", error="consent" if action != "status" else "")
            if action in ("beginAudio", "addAudio", "readAudio"):
                if self.job:
                    raise CloudError("active")
                if action == "beginAudio":
                    self.stage = (secrets.token_urlsafe(24), time.monotonic() + 600, {})
                    return dict(state="accepted", stage=self.stage[0])
                if action == "addAudio":
                    if not self.stage or p.get("stage") != self.stage[0] or self.stage[1] < time.monotonic():
                        raise CloudError("stale")
                    snap.cloud_cues.add(self.stage[2], p)
                    return dict(state="accepted")
                self.guard(api)
                item = self.pending
                if (
                    not item
                    or item["mode"] != "download"
                    or p.get("token") != item["token"]
                    or item["expires"] < time.monotonic()
                ):
                    raise CloudError("stale")
                parts = item["remote"]["records"]["cues"][p["slot"]]["parts"]
                index = p["index"]
                if type(index) is not int or not 0 <= index < len(parts):
                    raise CloudError("invalid")
                return dict(state="accepted", part=parts[index])
            if action in ("check", "unlock", "verify", "apply", "measure") and not self.job:
                self.ui = snap.cloud_portable.browser(p.get("display", {}))
                self.clips = {}
                if p.get("stage"):
                    if not self.stage or self.stage[0] != p["stage"] or self.stage[1] < time.monotonic():
                        raise CloudError("stale")
                    self.clips = snap.cloud_cues.validate(self.stage[2])
                self.stage = None
            if self.signup_pending and time.monotonic() - self.signup_pending[2] >= 3600:
                self.signup_pending = None
            if action == "cancelEmail":
                self.cancel_mail()
                return self.status()
            if action == "emailReturn":
                if self.job or self.account or not self.signup_pending:
                    return self.status("ignored")
                return self.launch(action, self.signup_pending[0], p.get("code"), self.signup_pending[1])
            if self.job:
                return self.finish(api) if action in ("status", "poll") else self.status("busy")
            if action in ("status", "poll"):
                return self.mail_status()
            if action in ("signup", "login") and not self.account:
                self.cancel_mail()
                return self.launch(action, p["email"].strip(), p["password"])
            if action in ("confirmEmail", "resendEmail") and not self.account:
                email = p.get("email")
                if not isinstance(email, str) or len(email) > 254:
                    raise CloudError("email")
                if action == "resendEmail":
                    return self.launch(action, email.strip())
                return self.launch(action, email.strip(), p.get("otp"))
            if action in ("authorize", "measure"):
                prompt = self.authorize(api, p.get("password"))
                if prompt:
                    return prompt
                if action == "authorize":
                    return self.status("authorized")
                local = snap.capture(api.store, api, self.ui, self.clips)
                snap.validated(local, api.store, api)
                sizes = client.measure(local)
                self.clips = {}
                return self.status(sizes=sizes, error="" if sizes["fits"] else "size")
            if not self.account:
                raise CloudError("login")
            if action == "logout":
                self.path.unlink(missing_ok=True)
                self.clear_preview()
                self.launch(action)
                self.account, self.key = {}, ""
                self.latest = self.pending = None
                return self.status("busy")
            if action in ("mobile","photos"):
                if p.get("confirm") is not True:
                    raise CloudError("consent")
                prompt = self.authorize(api, p.get("password"))
                if prompt:
                    return prompt
                self.latest = self.pending = None
                uid = self.account["uid"]
                if action=="photos":return self.photo_begin(api,p)
                path,key = mobile.binding(api,uid,p.get("mobileKey","").strip())
                self.mobile = dict(uid=uid,path=path,key=key,positions=p.get("positions") is True,display=snap.cloud_portable.browser(p.get("display",{})))
                channel,_=transit.scope(uid,mobile.wire.workspace_id(api.store),key)
                retry=[dict(p_channel=channel,p_id=i,p_sender=transit.PEER,p_digest=d)
                       for i,d in transit.history(api.store.db,channel).items()]
                return self.launch("mobileRead",p.get("decks") is True,retry)
            if action == "verify":
                prompt = self.authorize(api, p.get("password"))
                if prompt:
                    return prompt
                action = "check"
            if action == "check":
                self.guard(api)
                self.automatic = p.get("reconcile") is True
                self.recovery = ""
                self.pending = self.latest = None
                return self.launch(action)
            if action == "unlock" and self.latest and self.latest["revision"]:
                return self.preview(api, p["key"].strip())
            if action == "apply":
                return self.apply(api, p)
            raise CloudError("stale")
        except CloudError as exc:
            if str(exc) == "protected":
                self.clips = {}
                return self.lock_prompt(api)
            return self.status(
                "unlock" if str(exc) == "key" and self.latest and self.latest["revision"] else "ready",
                error=str(exc),
                backup=self.recovery,
            )
        except Exception:
            return self.status(error="local", backup=self.recovery)
