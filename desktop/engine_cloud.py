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
from learning_calendar import account_keys
import engine_account_import as imports
import engine_profiles as profiles


class Cloud:
    # Protocol policy is fixed by the engine. WebView parameters, including
    # requests left over from an older UI, cannot opt a PC back into file sync.
    records_only = True

    def __init__(self, api):
        self.store = api.store
        self.path = api.folder / "calix-cloud.dpapi"
        self.account = {}
        self.key_path = api.folder / "account-key.dpapi"
        self.switch_needed = False
        self.email_seal = None
        self.pending = self.job = self.latest = None
        self.signup_pending = None  # (address, PKCE verifier, monotonic start), never persisted
        self.key = ""
        self.recovery = ""
        self.mobile = None
        self.photos = None
        self.automatic = False
        self.migrate_library = None
        self.ui = {}
        self.stage = None
        self.clips = {}
        self.verified_until = 0
        self.verified_sections = frozenset()
        try:
            record = json.loads(secure_session.load_session(self.path) or b"{}")
            if record.get("database") == self.store.path.name and record.get("project") == client.PROJECT:
                self.account = record["account"]
                self.key = record.get("key", "")
        except (KeyError, TypeError, ValueError, AttributeError):
            self.account = {}
            self.key = ""
        incoming = profiles.incoming(api)
        if incoming:
            self.account, self.key = incoming, self.saved_key(incoming)
            self.save()
            (api.folder / "account-switch.dpapi").unlink(missing_ok=True)
        if self.account:
            self.switch_needed = profiles.needs_switch(api, self.account["uid"])
            if self.switch_needed:
                self.key = ""
            elif self.records_only and not profiles.owner(api):
                # A 1.10.4 session may predate its first upload. Bind that
                # profile before logout, expiry or consent withdrawal clears it.
                profiles.claim(api, self.account["uid"])

    def saved_key(self, account):
        # Logout discards the session, not the only copy of an older vault key.
        try:
            cached = json.loads(secure_session.load_session(self.key_path) or b"{}")
            if cached.get("project") == client.PROJECT and cached.get("uid") == account["uid"]:
                client.key_bytes(cached["key"])
                return cached["key"]
        except (TypeError, KeyError, ValueError, AttributeError):
            pass
        return ""

    def remember_key(self):
        if self.key and self.account and not self.switch_needed:
            client.key_bytes(self.key)
            raw = client.canonical(dict(project=client.PROJECT, uid=self.account["uid"], key=self.key))
            secure_session.save_session(self.key_path, raw)
            if secure_session.load_session(self.key_path) != raw:
                raise CloudError("local")

    def save(self):
        if self.switch_needed:
            return
        record = dict(
            database=self.store.path.name,
            project=client.PROJECT,
            key=self.key,
            account={k: self.account[k] for k in ("uid", "refresh", "email", "seal") if k in self.account},
        )
        secure_session.save_session(self.path, client.canonical(record))
        self.remember_key()

    def status(self, state="ready", **extra):
        if self.account and self.switch_needed:
            extra["switchProfile"] = True
        elif self.account and not self.account.get("seal") and self.key:
            extra["upgradeAvailable"] = True
        return dict(state=state, email=self.account.get("email", ""), **extra)

    def launch(self, action, *args):
        # Network jobs keep no reference to the API or to a database connection.
        account = self.account.copy()
        library = self.migrate_library if self.records_only else None
        result = {}

        def run():
            nonlocal account
            try:
                if action in ("signup", "resendEmail"):
                    verifier = client.new_email_verifier()
                    if action == "signup":
                        result["session"] = client.authenticate(*args, register=True, verifier=verifier)
                        if not result["session"]:
                            result["email_seal"] = account_keys.login_key(*args)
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
                if action == "connectAccount":
                    result["session"] = imports.verify(account["email"], args[0], account["uid"])
                    return
                if account.get("expires", 0) < time.time() + 60:
                    updated = client.authenticate(refresh=account["refresh"])
                    if updated["uid"] != account["uid"]:
                        raise CloudError("account")
                    if account.get("seal"):
                        updated["seal"] = account["seal"]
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
                    packet = client.request("/rest/v1/rpc/calix_mobile_read", {}, account["access"])
                    if not isinstance(packet, dict) or type(packet.get("revision")) is not int or packet["revision"] < 0:
                        raise CloudError("invalid")
                    if account.get("seal"):
                        result["mobile_key"] = account_keys.resolve(account, packet, args[2], "mobile")
                    result["mobile_packet"] = packet
                elif action == "mobileWrite":
                    revision, body = args
                    written = client.request("/rest/v1/rpc/calix_mobile_write",
                        {"p_expected":revision,"p_side":"aurora","p_body":body}, account["access"])
                    if type(written) is not int or written != revision + 1:
                        raise CloudError("stale")
                    result["revision"] = written
                elif action == "switchProfile":
                    result["switch"] = account["uid"]
                elif action == "importAccount":
                    from learning_calendar import cloud_workspace
                    cloud_workspace.prepare_reader(library)
                    result.update(imports.read_both(account, *args))
                elif action == "check":
                    from learning_calendar import cloud_workspace
                    cloud_workspace.prepare_reader(library)
                    saved, automatic = args
                    result["head"] = client.head(account["access"])
                    if automatic and account.get("seal"):
                        result["sync_key"] = account_keys.resolve(account, result["head"], saved)
                elif action == "upload":
                    previous, blob, key = args
                    if key and account.get("seal"):
                        actual = account_keys.load(account)
                        if not actual:
                            actual = account_keys.publish(account, key)
                        if not secrets.compare_digest(actual, key):
                            raise CloudError("stale")
                    result["head"] = client.append(account["access"], previous, blob)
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
            if result.get("email_seal"):
                self.email_seal = result["email_seal"]
            elif (not self.signup_pending or self.signup_pending[0].casefold() !=
                  result["signup_pending"][0].casefold()):
                self.email_seal = None
            self.signup_pending = result["signup_pending"]
        if result.get("session"):
            previous = self.account, self.key, self.switch_needed
            try:
                self.account = result["session"]
                if action == "emailReturn" and self.email_seal:
                    self.account["seal"] = self.email_seal
                self.switch_needed = profiles.needs_switch(api, self.account["uid"])
                if self.switch_needed:
                    self.key = ""
                elif previous[0].get("uid") != self.account["uid"]:
                    self.key = self.saved_key(self.account)
                if self.records_only and not self.switch_needed:
                    # Work created between login and first sync still belongs to
                    # that account, even if the first network write fails.
                    profiles.claim(api, self.account["uid"])
                self.save()
            except Exception:
                self.account, self.key, self.switch_needed = previous
                raise
            if previous[0].get("uid") != self.account["uid"]:
                self.verified_sections = frozenset()
                self.verified_until = 0
            self.signup_pending = self.email_seal = None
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
                    and not pending.get("import_receipt")
                    and not pending.get("interrupted")
                ):
                    self.guard(api)
                    return self.status(error="stale", retry=True, backup=self.recovery)
            if result["error"] == "expired":
                self.remember_key()
                self.clear_preview()
                self.account = {}
                self.key = ""
                self.path.unlink(missing_ok=True)
            if action == "check" and result["error"] == "upgradeAccount":
                self.latest = result["head"]
                return self.status("legacyKey")
            raise CloudError(result["error"])
        if action == "switchProfile":
            self.guard(api)
            if not self.switch_needed or result.get("switch") != self.account["uid"]:
                raise CloudError("stale")
            profiles.select(api, self.account)
            return self.status("restart")
        if action == "connectAccount":
            return self.status("connected")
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
            key = result.get("mobile_key", key)
            packet = result["mobile_packet"]
            revision = packet["revision"]
            if type(revision) is not int or revision < 0:
                raise CloudError("invalid")
            incoming = None
            workspace = mobile.cloud_workspace(api.store, uid)
            if revision:
                incoming = mobile.unseal(packet, key, uid)
                remote_id = incoming["workspace"]
                if remote_id != workspace:
                    # A new PC may join an existing encrypted phone mailbox only
                    # after it has synchronized the same account's desktop data.
                    if (not result.get("mobile_key") or context["paired"] or
                            api.store.get_meta(mobile.workspace_key(uid))):
                        raise CloudError("mobileWorkspace")
                    link = json.loads(api.store.get_meta(snap.LINK) or "{}")
                    if link.get("uid") != uid:
                        raise CloudError("syncFirst")
                    transit.scope(uid, remote_id, key)
                    workspace = remote_id
            secure_session.save_session(context["path"], key.encode())
            if secure_session.load_session(context["path"]) != key.encode():
                raise CloudError("local")
            conflicts = incoming["snapshot"]["conflicts"] if revision and packet["side"]=="aurora" else []
            if revision and packet["side"] == "vesper":
                conflicts = mobile.accept(api, incoming, revision, uid, positions=context.get("positions",False))
                context["closet"]=mobile.stage_styles(api,incoming,context["display"],conflicts)
            outgoing = mobile.capture(api,context["display"],conflicts,positions=context.get("positions",False))
            outgoing["workspace"] = workspace
            api.store.set_meta(mobile.workspace_key(uid), workspace)
            profiles.claim(api, uid)
            outgoing["acknowledged"] = mobile.receipt(incoming,packet.get("side"))
            if "anki" in result:
                outgoing["extra"]["ankiReview"] = result["anki"]
            body = mobile.seal(outgoing,key,uid,"aurora",revision+1)
            context.update(key=key,conflicts=len(conflicts),bytes=len(body))
            self.mobile = context
            return self.launch("mobileWrite",revision,body)
        self.latest = result["head"]
        if action == "importAccount":
            self.guard(api)
            if not result.get("verified_seal"):
                raise CloudError("verifyAccount")
            self.account["seal"] = result["verified_seal"]
            self.save()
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
            profiles.claim(api, self.account["uid"])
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
        return self.preview(api, result.get("sync_key", ""), result.get("import_source"))

    def photo_begin(self,api,p):
        """A photo never enters the normal Vesper or desktop backup packet."""
        self.guard(api)
        if p.get("context")!=transit.planner.context(api.store):raise CloudError("stale")
        uid=self.account["uid"]
        path,key=mobile.binding(api,uid)
        if not path.exists() or secure_session.load_session(path)!=key.encode():raise CloudError("photoPair")
        channel,secret=transit.scope(uid,mobile.cloud_workspace(api.store, uid),key)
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

    @staticmethod
    def locked_sections(api):
        state = api.security.state()
        return [key for key in ("timetable", "grades")
                if state["policy"][key] and key not in state["unlocked"]]

    def lock_prompt(self, api, rejected=False):
        state = api.security.state()
        return self.status("localAuth", credentialMode=state["credential_mode"],
                           protectedSections=self.locked_sections(api),
                           retryAfter=state["retry_after"], rejected=rejected)

    def authorize(self, api, password, sections=None):
        # A challenge is not an incorrect attempt. Never send a PC credential
        # to the network worker or reuse it as the account password.
        if api.security.material and password:
            self.verified_until = 0
            self.verified_sections = frozenset()
            try:
                api.dispatch("security.verify", {"password": password})
            except ValueError:
                return self.lock_prompt(api, rejected=True)
            # Only the protected sections explicitly named in this prompt.
            # This short-lived grant never changes the normal page locks.
            if sections and sections == self.locked_sections(api):
                self.verified_sections = frozenset(sections)
            self.verified_until = time.monotonic() + 300
        self.guard(api)
        return None

    def guard(self, api):
        if api.security.material and self.verified_until < time.monotonic():
            raise CloudError("protected")
        try:
            api.security.require("cloud.authorize")
            for section in ("timetable", "grades"):
                if section not in self.verified_sections:
                    api.security.require(section + ".read")
        except ValueError:
            raise CloudError("scopes") from None
        if (api.focus.has_unfinished_session() or getattr(api.focus, "_anki_checkpoint", None)
                or practice.has_active(api.store) or api.vesper_transfer):
            raise CloudError("active")

    @staticmethod
    def media(snapshot):
        if snapshot["schema"] == 3 and "transfer" not in snapshot["records"]:
            return {
                slot: dict(name=item["name"], count=len(item["parts"]))
                for slot, item in snapshot["records"]["cues"].items()
            }
        return None

    def preview(self, api, entered="", importing=None):
        self.guard(api)
        self.pending = None
        uid, rev = self.account["uid"], self.latest["revision"]
        marker = json.loads(api.store.get_meta(snap.LINK) or "{}")
        if (marker and marker["uid"] != uid) or profiles.needs_switch(api, uid):
            raise CloudError("account")
        if self.records_only and not rev and not self.account.get("seal"):
            return self.status("connectNeeded", upgradeAvailable=True)
        local = snap.capture(api.store, api, self.ui, self.clips, records_only=self.records_only)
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
        review = None
        if importing:
            if mode != "current" or not rev:
                raise CloudError("syncFirst")
            target, review = imports.combine(api, local, importing, local)
            mode = "merge"
        if mode == "current":
            profiles.claim(api, uid)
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
        managed = bool(self.automatic and self.account.get("seal") and key)
        if not rev and not managed:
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
            managed=managed,
            import_receipt=importing["receipt"] if importing else "",
            expires=time.monotonic() + (300 if importing else 600),
        )
        # WebView swaps the IndexedDB audio clips immediately before apply.
        # Save the original clips on disk before exposing a download token.
        media = self.media(target) if mode == "download" and not self.records_only else None
        if self.automatic and media is not None and (media or self.clips):
            self.backup_before_sync(api, self.pending, local)
        self.clips = {}
        return self.status(
            "importPreview" if review else mode,
            review=review,
            media=media,
            sizes=sizes,
            token=token,
            revision=rev,
            savedAt=self.latest.get("savedAt"),
            recoveryKey=key if not rev and not managed else "",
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
        if fingerprint(snap.capture(api.store, api, self.ui, self.clips, records_only=self.records_only)) != pending["digest"]:
            raise CloudError("stale")
        self.recovery = str(path)
        if pending["mode"] != "upload":
            # The standard .calix archive omits browser options and LMS history.
            extra = dict(
                avatar=api.settings.get("avatar", ""),
                portable=local["records"]["portable"],
                cues=local["records"]["cues"],
            )
            if "transfer" in local["records"]:
                extra["transfer"] = local["records"]["transfer"]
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
        if not rev and not pending.get("managed") and p.get("confirm") != key[-6:]:
            raise CloudError("key")
        if pending.get("import_receipt") and not pending.get("merged") and p.get("confirmImport") is not True:
            raise CloudError("verifyAccount")
        if profiles.needs_switch(api, uid):
            raise CloudError("stale")
        local = snap.capture(api.store, api, self.ui, self.clips, records_only=self.records_only)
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
            return self.launch("upload", rev, blob, key if self.automatic and self.account.get("seal") else "")
        self.pending = None
        from learning_calendar.focus import FocusClock
        from learning_calendar.preferences import write_settings

        avatar = api.settings.get("avatar", "")
        if not self.records_only:
            avatar = pending["remote"]["records"].get("avatar", avatar)
        previous_settings = api.settings
        portable = value.get("portable", {})
        updated = dict(api.settings, avatar=avatar, **portable.get("settings", {}))
        if (updated.get("nickname") and updated.get("department") and
                updated.get("graduation_year") and updated.get("graduation_month")):
            updated["onboarding_complete"] = True
        restored_ui = portable.get("browser", self.ui)
        # A vault might have been unlocked again during the network round
        # trip. Never keep the previous key active after replacing its header.
        profiles.claim(api, uid)
        if api.vault:
            api.vault.close()
            api.vault = None
        api.focus.close()
        try:
            if updated != api.settings:
                write_settings(api.settings_path, updated)
                api.settings = updated
            from learning_calendar.cloud_workspace import restoring
            with restoring(api, local["records"].get("transfer"), value.get("transfer")):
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
        # A vault created before the first visit to the orchard has no growth
        # anchors. The first screen read initializes them. Include those same
        # local defaults in the acknowledged fingerprint, never as a new edit.
        if self.records_only and any(not api.store.get_meta(name) for name in (
            "focus_growth_baseline", "focus_practice_anchor", "focus_tier_credit", "focus_stage"
        )):
            api.focus.rewards()
        self.ui = restored_ui
        self.clips = pending["remote"]["records"].get("cues", self.clips)
        applied = snap.capture(api.store, api, self.ui, self.clips, records_only=self.records_only)
        if "transfer" in value:
            # An editor may save again immediately after releasing its lock.
            # Acknowledge only the state we applied, so the next sync sees that edit.
            applied["records"]["transfer"]["workspace"] = value["transfer"]["workspace"]
        snap.link(
            api.store,
            uid,
            rev,
            fingerprint(applied),
            fingerprint(pending["remote"]),
            self.latest["body"],
        )
        self.clips = {}
        if pending.get("import_receipt"):
            api.store.set_meta("calix_import_" + pending["import_receipt"], "1")
        return self.status(
            "downloaded",
            imported=bool(pending.get("import_receipt")),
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
        self.signup_pending = self.email_seal = None
        # Discard late responses after cancellation or locking, even if the
        # HTTP worker already returned a session while the UI was unmounted.
        if self.job and self.job[1] in ("signup", "resendEmail", "emailReturn", "confirmEmail", "login",
                                           "connectAccount", "importAccount", "switchProfile"):
            self.job = None

    def clear_preview(self):
        self.cancel_mail()
        self.mobile = None
        self.verified_until = 0
        self.verified_sections = frozenset()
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
            if action == "indicator":
                # A toolbar probe may never consume a pending worker result.
                signal = ("busy" if self.job else "attention" if self.switch_needed
                          else "online" if self.account and consent.get("allowed") else "off")
                return {"signal": signal}
            if action == "status" and api.profile_restart:
                return self.status("restart")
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
                    # Consent withdrawal invalidates credentials and cancels the
                    # transfer. It must not destroy the only key to a legacy vault.
                    self.remember_key()
                    self.path.unlink(missing_ok=True)
                    self.switch_needed = False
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
                if self.records_only:
                    raise CloudError("schema")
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
            if action in ("check", "unlock", "verify", "apply", "measure", "importAccount") and not self.job:
                if action not in ("apply", "unlock"):
                    self.migrate_library = getattr(api, "reader_library", None) if api.folder == api.device_folder else None
                if self.records_only and p.get("stage"):
                    raise CloudError("schema")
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
                prompt = self.authorize(api, p.get("password"),
                                        p.get("protectedSections") if action == "authorize" else None)
                if prompt:
                    return prompt
                if action == "authorize":
                    return self.status("authorized")
                local = snap.capture(api.store, api, self.ui, self.clips, records_only=self.records_only)
                snap.validated(local, api.store, api)
                sizes = client.measure(local)
                self.clips = {}
                return self.status(sizes=sizes, error="" if sizes["fits"] else "size")
            if not self.account:
                raise CloudError("login")
            if action == "logout":
                self.remember_key()
                self.path.unlink(missing_ok=True)
                self.switch_needed = False
                self.clear_preview()
                self.launch(action)
                self.account, self.key = {}, ""
                self.latest = self.pending = None
                return self.status("busy")
            if action == "cancelPreview":
                self.pending = self.latest = None
                self.clips = {}
                return self.status()
            if self.switch_needed or profiles.needs_switch(api, self.account["uid"]):
                if not self.switch_needed:
                    raise CloudError("account")
                if action == "switchProfile" and p.get("confirm") is True:
                    self.guard(api)
                    return self.launch(action)
                return self.status("chooseProfile")
            if action == "connectAccount":
                self.guard(api)
                self.pending = self.latest = None
                return self.launch(action, p["password"])
            if action == "importAccount":
                self.guard(api)
                self.pending = self.latest = None
                self.automatic = True
                self.recovery = ""
                return self.launch(action, p["password"], p["sourceEmail"], p["sourcePassword"], self.key)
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
                paired = path.exists() and secure_session.load_session(path) == key.encode()
                self.mobile = dict(uid=uid,path=path,key=key,paired=paired,positions=p.get("positions") is True,display=snap.cloud_portable.browser(p.get("display",{})))
                channel,_=transit.scope(uid,mobile.cloud_workspace(api.store,uid),key)
                retry=[dict(p_channel=channel,p_id=i,p_sender=transit.PEER,p_digest=d)
                       for i,d in transit.history(api.store.db,channel).items()]
                return self.launch("mobileRead",p.get("decks") is True,retry,
                                   key if paired or p.get("mobileKey") else "")
            if action == "verify":
                prompt = self.authorize(api, p.get("password"))
                if prompt:
                    return prompt
                action = "check"
            if action == "check":
                self.guard(api)
                self.automatic = self.records_only or p.get("reconcile") is True
                if self.records_only and not self.account.get("seal") and not self.key:
                    return self.status("connectNeeded", upgradeAvailable=True)
                self.recovery = ""
                self.pending = self.latest = None
                return self.launch(action, self.key, self.automatic)
            if action == "unlock" and self.latest and self.latest["revision"]:
                if self.records_only and self.account.get("seal"):
                    self.guard(api)
                    return self.launch("check", p["key"].strip(), True)
                return self.preview(api, p["key"].strip())
            if action == "apply":
                return self.apply(api, p)
            raise CloudError("stale")
        except CloudError as exc:
            if str(exc) == "protected" or (
                str(exc) == "scopes" and action == "authorize" and not p.get("password")
            ):
                self.clips = {}
                return self.lock_prompt(api)
            return self.status(
                "unlock" if str(exc) == "key" and self.latest and self.latest["revision"] else "ready",
                error=str(exc),
                backup=self.recovery,
            )
        except Exception:
            return self.status(error="local", backup=self.recovery)
