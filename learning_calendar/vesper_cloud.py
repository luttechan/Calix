"""One authenticated Vesper mailbox per account. Devices own their media and login state."""
import base64
import json
import secrets
from datetime import datetime
from uuid import uuid4
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.exceptions import InvalidTag
from . import calix_cloud_client as client, cloud_snapshot as snap, cloud_portable, local_backup
from . import cloud_finance, household, work_pay, vesper_preferences
from . import vesper_records as wire, planner, research, practice, semester_archive, secure_session
from .calix_cloud_client import CloudError, fingerprint, canonical
from .models import KST

LIMIT = 16 * 1024 * 1024


def _aad(uid, side, rev):
    return f"calix-mobile-v1|{client.PROJECT}|{uid}|{side}|{rev}".encode()


def seal(data, key, uid, side, rev):
    payload = canonical(data)
    if len(payload) > LIMIT:
        raise CloudError("size")
    nonce = secrets.token_bytes(12)
    blob = nonce + AESGCM(client.key_bytes(key)).encrypt(nonce, payload, _aad(uid, side, rev))
    return base64.b64encode(blob).decode("ascii")


def unseal(packet, key, uid):
    rev, side = packet["revision"], packet["side"]
    if type(rev) is not int or rev < 1 or side not in ("aurora", "vesper"):
        raise CloudError("invalid")
    try:
        data = base64.b64decode(packet["body"], validate=True)
        if len(data) > LIMIT + 28:
            raise CloudError("size")
        raw = AESGCM(client.key_bytes(key)).decrypt(data[:12], data[12:], _aad(uid, side, rev))
        return json.loads(raw)
    except InvalidTag:
        raise CloudError("mobileKey") from None


def workspace_key(uid):
    return "calix_mobile_" + fingerprint([client.PROJECT, uid])


def cloud_workspace(store, uid):
    # Direct Wi-Fi pairing and its receipts remain local to this PC.
    return store.get_meta(workspace_key(uid)) or wire.workspace_id(store)


def binding(api, uid, supplied=""):
    path = api.folder / ("vesper-" + fingerprint([uid, wire.workspace_id(api.store)]) + ".dpapi")
    saved = secure_session.load_session(path)
    key = supplied or (saved.decode() if saved else client.new_key())
    client.key_bytes(key)
    return path, key


def qr(key):
    from qrcodegen import QrCode
    code = QrCode.encode_text("calix-mobile:" + key, QrCode.Ecc.MEDIUM)
    size = code.get_size()
    return ["".join("1" if code.get_module(x,y) else "0" for x in range(size)) for y in range(size)]


def installed(api):
    try:
        return api.orchard_pack.mode.read_text(encoding="utf-8") == "true"
    except OSError:
        return False


def mobile_decks():
    """Optional, bounded scheduler snapshot. Never read note bodies or media."""
    from . import anki
    try:
        view = anki.read_review(forecast=True)
        stamp = datetime.now(KST).isoformat(timespec="seconds")
        def counts(raw, fields):
            return {k: raw[k] for k in fields if type(raw.get(k)) is int and 0 <= raw[k] < 2**53}
        def entry(row):
            value = counts(row, ("new", "learning", "review"))
            if isinstance(row.get("forecast"),dict):
                value["forecast"] = counts(row["forecast"], ("overdue","today","tomorrow","pending","ifSkipped"))
            return value
        if len(view["decks"]) > 4096:
            return {"issue":"size"}
        decks = []
        for raw in view["decks"]:
            if type(raw.get("id")) is not int or not 0 < raw["id"] < 2**53 or not isinstance(raw.get("name"),str):
                return {"issue":"data"}
            decks.append(dict(entry(raw), id=str(raw["id"]), name=raw["name"][:320]))
        result = dict(entry({**view["totals"],"forecast":view.get("forecast")}), stamp=stamp, decks=decks)
        return result if len(canonical(result)) <= 768*1024 else {"issue":"size"}
    except (ValueError, OSError, TypeError, KeyError, OverflowError):
        return {"issue":"offline"}


def receipt(previous, side):
    if not previous:
        return ""
    value = previous.get("offer",{}).get("receipt") if side=="vesper" else previous.get("acknowledged")
    if isinstance(value,str) and 1<=len(value)<=64 and value.isascii() and all(x.isalnum() or x=="-" for x in value):
        return value
    return ""


SLOTS = ("title","frame","nameplate","orchard","profile")


def regalia_state(clock):
    from . import regalia
    book = regalia.progress(clock)
    stats = clock.achievements()
    book["trials"] = stats["hyper_trials"]
    return book


def styles(display):
    return {slot:display.get("calix-focus-"+slot,"") for slot in SLOTS}


def stage_styles(api, response, display, conflicts):
    """Stage only appearance identifiers. The UI still checks entitlement before rendering."""
    import re
    source=styles(display)
    pending={}
    for edit in response.get("edits",[]):
        if edit.get("kind")!="style": continue
        slot=edit["id"]
        if slot=="pet":continue
        value=edit.get("value") or {}
        selection=value.get("choice")
        if (slot not in source or not installed(api) or slot in pending or
                value.get("id")!=slot or not isinstance(selection,str) or
                (slot in ("orchard","profile") and selection not in ("","orchard","city","commute","river","exam","overlook","library","lastclass","temple","sealedArchive","starHall","eternalTemple")) or
                not re.fullmatch("[A-Za-z0-9_/-]{0,100}",selection) or
                (selection!=source[slot] and edit.get("base")!=fingerprint(source[slot]))):
            conflicts.append("planner/style/"+slot)
            continue
        pending[slot]={"before":source[slot],"after":selection}
    for slot,pick in pending.items():
        display["calix-focus-"+slot]=pick["after"]
    return pending


def _ledger(store):
    # Existing CalixCloud consent covered desktop copies only. Forwarding to
    # the phone requires a distinct opt-in for each profile.
    if not cloud_finance.enabled(store) or snap.consent(store).get("vesperFinance") is not True:
        return None
    return cloud_finance.validate({
        "household": household.export_local(store),
        "work_pay": work_pay.export_local(store),
    })


def _apply_ledger(store, ident, base, value):
    current = _ledger(store)
    if not current or ident != "ledger" or not value:
        raise ValueError()
    cloud_finance.validate(value)
    if current == value:
        return
    # A PC may have edited the book after sending the phone its baseline.
    # In that case return the new snapshot for a three-way rebase on the phone.
    if fingerprint(current) != base:
        raise ValueError()
    # An omitted account, receipt or shift is not a delete. Reuse desktop
    # validation, explicit tombstones and posting reconciliation in one transaction.
    merged = cloud_finance.merge(value, current, current)
    cloud_finance.restore(store, merged)


def capture(api, ui, conflicts, *, positions=False, week=None):
    store = api.store
    health = snap.consent(store).get("health") is True
    snapshot = wire.outgoing(api, wire.KINDS, conflicts)
    if positions:
        from .reader_progress import attach_positions
        attach_positions(api, {"readerVersion":1}, snapshot, LIMIT // 2)
    snapshot.update(schoolRevision=1, nickname=api.settings["nickname"])
    for event in snapshot["school"]:
        event["url"] = cloud_portable.clean_url(event.get("url")) if event.get("url") else None
    for row in snapshot["records"]["journal"].values():
        # Keep the revision for conflict detection, omit rich text with inline attachments.
        row["value"].pop("html", None)
    work = None
    if installed(api):
        from . import vesper_workshop
        rewards = api.focus.rewards()
        work = vesper_workshop.info(api, rewards, ui or {})
    data = local_backup._personal_records(store, media=False)
    extra = {k:v for k,v in data.items() if k not in ("format","version","vault","journals","focus_sessions")}
    extra.pop("focus_pet_pin", None)
    if not health:
        extra["planner"] = {k:extra["planner"][k] for k in snap.STUDY}
    extra["practice"]["active"] = []
    extra["portable"] = cloud_portable.capture(api, ui)
    extra["research"] = research.export_local(store)
    extra["researchProgram"] = research.program(store.timetable_config()["main"])
    extra["semester_history"] = semester_archive.export_local(store)
    extra["focus_activities"] = local_backup._rows(store.db,
        "SELECT f.id,f.day,f.seconds,a.title,a.review FROM focus_sessions f JOIN focus_activities a ON f.id=a.id")
    if work:
        work["ledger"] = regalia_state(api.focus)
        work["styles"] = styles(ui or {})
        work["styles"]["pet"] = extra["focus_pet_appearance"]
        extra["workshop"] = work
        extra["rewards"] = {k:rewards[k] for k in ("grape","earnedTier","balance","paidBalance","streak","pets_left",
                            "watered_today","free","tierCredit","current","next","stageGrowth","growth")}
    versions = {kind+"/"+row["id"]: fingerprint(row)
                for kind,rows in extra["planner"].items() for row in rows}
    extra["sharedSettings"] = vesper_preferences.snapshot(api, week)
    versions.update({"setting/" + k: fingerprint(v) for k, v in extra["sharedSettings"].items()})
    finance = _ledger(store)
    if finance is not None:
        extra["finance"] = finance
        versions["finance/ledger"] = fingerprint(finance)
    if work:
        versions.update({"style/"+slot:fingerprint(choice) for slot,choice in work["styles"].items()})
    from . import enrollment
    versions.update({"enrollment/"+k:enrollment._revision(r) for k,r in extra.get("enrollment",{}).items()})
    versions.update({"research/"+r["id"]:r["rev"] for r in extra["research"]})
    versions.update({"examPlan/"+r["id"]:r["rev"] for r in extra["practice"]["plan"]})
    versions.update({"exam/"+r["id"]:r["rev"] for r in extra["practice"]["record"]})
    return dict(workspace=wire.workspace_id(store),snapshot=snapshot,health=health,extra=extra,versions=versions)


def planner_edit(store, kind, ident, base, value, health):
    if kind not in planner.LIMITS or (not health and kind not in snap.STUDY):
        raise ValueError()
    (planner._day if kind=="day" else planner._id)(ident)
    db = store.db
    raw = db.execute("SELECT data FROM planner_items WHERE kind=? AND id=?", (kind,ident)).fetchone()
    current = json.loads(raw[0]) if raw else None
    if current == value:
        return
    if (fingerprint(current) if current else None) != base:
        raise ValueError()
    if value is None:
        if kind == "book" and db.execute("SELECT 1 FROM planner_items WHERE kind='quote' AND parent=?", (ident,)).fetchone():
            raise ValueError()
        planner._delete(db,kind,ident)
    else:
        row = dict(value, id=ident)
        if current is None and kind!="day":
            row.pop("id")
        today=planner.today_key()
        written=row.pop("readingDate",None)
        if written is not None:
            if kind not in ("book","quote") or planner._day(written)>today:
                raise ValueError()
        actual = planner._save(db,kind,row,written or today)
        if actual != ident or (kind=="book" and written is not None):
            item = planner._get(db,kind,actual)
            if kind=="book" and written is not None:
                # Multiple days of phone edits can be posted as one change.
                # Never count baseline pages from a new registration as reading.
                log=row.get("log",{})
                if not isinstance(log,dict) or any(planner._day(day)>today for day in log):
                    raise ValueError()
                candidate=planner._validate("book",{**item,"log":log})
                if current:
                    limit=sum(current.get("log",{}).values())+max(0,item["page"]-current["page"])
                    # A downward correction can also remove baseline pages.
                    if sum(candidate["log"].values())>max(limit,sum(item["log"].values())):
                        raise ValueError()
                item=candidate
                if item["state"]=="finished" and row.get("finished"):
                    completed=planner._day(row["finished"])
                    if completed>today:
                        raise ValueError()
                    item["finished"]=(current or {}).get("finished") or completed
            if actual != ident:
                db.execute("DELETE FROM planner_items WHERE kind=? AND id=?", (kind,actual))
            planner._put(db,kind,dict(item,id=ident))
    planner._bump(store)


def research_changes(store, changes):
    """Apply a connected set of offline edits, including circular paper/project links."""
    db=store.db
    graduate=research.program(store.timetable_config()["main"])=="graduate"
    prepared={}
    pending=0
    for edit in changes:
        ident=research._id(edit["id"],paper=True)
        row=edit.get("value")
        old=research._get(db,ident)
        if (not isinstance(row,dict) or row.get("id",ident)!=ident or ident in prepared
                or (old or {}).get("rev")!=edit.get("base")):
            raise ValueError()
        kind=row.get("kind",(old or {}).get("kind"))
        if (kind not in research.KINDS or (old and old["kind"]!=kind)
                or (not graduate and kind in research.GRADUATE)):
            raise ValueError()
        if not old:
            research._id(ident)
            pending+=1
        prepared[ident]=(old,{**row,"kind":kind,"id":ident})
    if pending and db.execute("SELECT count(*) FROM research_entries").fetchone()[0]+pending>research.LIMIT:
        raise ValueError()
    # Create placeholders within this transaction only. _save resolves the full
    # graph with the desktop validator before the transaction can commit.
    with db:
        for ident,(old,row) in prepared.items():
            if not old:
                old=research._fields(dict(id=ident,kind=row["kind"],title=row.get("title"),
                    archived=row.get("archived",False),rev=uuid4().hex,
                    updated=datetime.now(KST).isoformat(timespec="microseconds")))
                research._write(db,old)
            row["rev"]=old["rev"]
        for _,row in sorted(prepared.values(),key=lambda item:(not item[1].get("archived"),item[1]["kind"]!="project")):
            raw={**research._get(db,row["id"]),**row}
            if raw.get("manuscript") is not None:
                research._manuscript(raw["manuscript"])
            elif "manuscript" in raw:
                raise ValueError()
            research._save(store,raw,graduate)


def apply_research(store, changes):
    # Only connected records share a transaction, so a stale paper does not
    # block an unrelated meeting or note.
    root={}
    def find(key):
        root.setdefault(key,key)
        while root[key]!=key:
            root[key]=root[root[key]]
            key=root[key]
        return key
    for edit in changes:
        value=edit.get("value") or {}
        key=find(edit["id"])
        links=[value.get("project")]
        if value.get("kind")=="degree":
            links.append("#degree")
        if isinstance(value.get("links"),list):
            links.extend(value["links"][:100])
        if "manuscript" in value:
            try:
                links.extend(research._related({"manuscript":research._manuscript(value["manuscript"])}))
            except (ValueError,TypeError,KeyError):
                pass
        for link in links:
            if link and isinstance(link,str):
                root[find(link)]=key
    groups={}
    for edit in changes:
        groups.setdefault(find(edit["id"]),[]).append(edit)
    conflicts=[]
    for group in groups.values():
        try:
            research_changes(store,group)
        except (ValueError,TypeError,KeyError,OverflowError):
            conflicts.extend("planner/research/"+e["id"] for e in group)
    return conflicts


def study_edit(store, kind, ident, base, value):
    db = store.db
    if kind=="enrollment":
        from . import enrollment
        if not isinstance(value,dict) or value.get("id")!=ident:
            raise ValueError()
        enrollment._string(ident,40,False)
        plans=enrollment.export_records(store)
        if ident!=ident.strip() or any(ord(c)<32 for c in ident) or ident in (".",".."):
            raise ValueError()
        old=plans.get(ident)
        if (enrollment._revision(old) if old else None)!=base:
            raise ValueError()
        plans[ident]=dict(sheet=enrollment.validate_sheet(value.get("sheet")),updated=datetime.now(KST).isoformat(timespec="microseconds"))
        enrollment.restore(store,plans)
        return
    if kind in ("examPlan","exam"):
        record_type="plan" if kind=="examPlan" else "record"
        old=practice._get(db,record_type,practice._id(ident))
        if (old or {}).get("rev")!=base:
            raise ValueError()
        if value is None:
            if old and record_type=="plan":
                practice._remove(db,record_type,ident)
                return
            raise ValueError()
        if not isinstance(value,dict) or value.get("id",ident)!=ident:
            raise ValueError()
        if not old:
            count=db.execute("SELECT COUNT(*) FROM practice_items WHERE kind=?", (record_type,)).fetchone()[0]
            if count>=practice.LIMITS[record_type]:
                raise ValueError()
        if "paper" in value or kind=="examPlan":
            if old and record_type=="record":
                item={**old,"assessment":value.get("assessment",{})}
            else:
                paper=practice.paper(value.get("paper"))
                item=dict(id=ident,stamp=value["stamp"],paper=paper)
                if record_type=="record":
                    item.update(label=value.get("label",""),assessment=value.get("assessment",{}),
                                spent=practice._int(value.get("spent",0),practice._work(paper,practice.total(paper))))
            practice._put(db,record_type,item)
            return
    elif value is None:
        raise ValueError()
    if kind=="research":
        research_changes(store,[dict(id=ident,value=value,base=base)])
    else:
        old = practice._get(db,"record",practice._id(ident))
        if (old or {}).get("rev") != base: raise ValueError()
        if old:
            if old["paper"]["code"]!="ios": raise ValueError()
            item = old
        else:
            if db.execute("SELECT count(*) FROM practice_items WHERE kind='record'").fetchone()[0]>=practice.LIMITS["record"]:
                raise ValueError()
            minutes = practice._int(value["duration"],720,1)
            item = dict(id=ident,stamp=value["stamp"],spent=practice._int(value["spent"],minutes*60000),
                        paper=dict(code="ios",title=value["title"],rule="sum",
                        stages=[dict(name="시험",minutes=minutes)],fields=[dict(name="총점",full=100,count=0,method="manual")]))
        score = value.get("score")
        item["assessment"] = dict(overall=float(score) if score else None,note=value.get("note",""))
        practice._put(db,"record",item)


def deposit(api):
    from . import home_stars
    store = api.store
    pending = json.loads(store.get_meta("vesper_deposits","[]"))
    if not pending:
        return
    site = home_stars.departure(store,api.focus.rewards())
    if not site:
        return
    with store.db:
        for identifier,seconds in pending:
            home_stars.settle(store,"vesper:"+identifier,site,seconds)
        store.set_meta("vesper_deposits","[]",_commit=False)


def apply_rest(store,ident,row):
    planner._id(ident)
    day=planner._day(row.get("day"))
    seconds=planner._integer(row.get("seconds"),1,86400)
    if day>planner.today_key() or row.get("id")!=ident:
        raise ValueError()
    tag="vesper_rest_"+ident
    printed=fingerprint([day,seconds])
    before=store.get_meta(tag)
    if before:
        if before!=printed:
            raise ValueError()
        return
    count=store.db.execute("SELECT seconds FROM focus_rest WHERE day=?",(day,)).fetchone()
    if (count[0] if count else 0)+seconds>86400:
        raise ValueError()
    store.db.execute("""INSERT INTO focus_rest VALUES(?,?) ON CONFLICT(day)
                     DO UPDATE SET seconds=focus_rest.seconds+excluded.seconds""",(day,seconds))
    store.set_meta(tag,printed,_commit=False)


def mobile_order(e):
    value=e.get("value") or {}
    kind=e["kind"]
    if kind in ("room","care") and type(value.get("sequence")) is int:
        return 0,value["sequence"]
    if not value and kind=="quote":
        return 1,0
    if kind in ("book","medicine","habit"):
        if not value or value.get("archived"):
            return 5,0
        return 2,int(bool(value.get("pinned")))
    if kind=="goal":
        return 2,int(bool(value.get("pinned")))
    return 3,0


def receipt_versions(snapshot, offer):
    """Return only fingerprints of accepted records for the sender's receipt."""
    accepted = {}
    if offer.get("recordFeedback") is not True:
        return accepted
    refused = set(snapshot["conflicts"])
    for kind, changes in offer["changes"].items():
        records = snapshot["records"].get(kind)
        if records is None:
            continue
        for key, change in changes.items():
            name = kind + "/" + key
            if name in refused:
                continue
            if key in records:
                accepted[name] = records[key]["revision"]
            elif change.get("value") is None:
                accepted[name] = ""
    return accepted


def desk_receipts(store, edits, conflicts):
    """Bind later phone edits to the version that the PC actually applied."""
    accepted, refused = {}, set(conflicts)
    plans = None
    for edit in edits:
        kind, ident = edit["kind"], edit["id"]
        key = "planner/" + kind + "/" + ident
        if key in refused:
            continue
        if kind in planner.LIMITS:
            raw = store.db.execute(
                "SELECT data FROM planner_items WHERE kind=? AND id=?", (kind, ident)
            ).fetchone()
            accepted[key] = fingerprint(json.loads(raw[0])) if raw else ""
        elif kind == "research":
            accepted[key] = (research._get(store.db, ident) or {}).get("rev", "")
        elif kind in ("examPlan", "exam"):
            target = "plan" if kind == "examPlan" else "record"
            accepted[key] = (practice._get(store.db, target, ident) or {}).get("rev", "")
        elif kind == "enrollment":
            from . import enrollment
            if plans is None:
                plans = enrollment.export_records(store)
            if ident in plans:
                accepted[key] = enrollment._revision(plans[ident])
    return accepted


def accept(api, response, rev, uid, *, positions=False, confirmed=None):
    store = api.store
    offer = response["offer"]
    if not isinstance(offer,dict) or offer.get("avatar") is not None or offer.get("avatarVersion") is not None:
        raise CloudError("invalid")
    edits = response.get("edits",[])
    if not isinstance(edits,list) or len(edits)>6000:
        raise CloudError("size")
    marker = "vesper_receipt_" + fingerprint([uid,rev,response])
    receipt = store.get_meta(marker)
    if receipt:
        saved = json.loads(receipt)
        if isinstance(saved, dict):
            if confirmed is not None:
                confirmed.update(saved.get("versions", {}))
            return saved["conflicts"]
        return saved
    if positions and offer.get("readerVersion")==1:
        from .reader_progress import validate
        try:
            validate(offer.get("readerProgress", {}))
        except ValueError:
            raise CloudError("invalid") from None
    changes = offer.get("changes")
    if (not (positions and offer.get("readerVersion")==1) and not edits and isinstance(changes, dict) and all(k in wire.KINDS and rows == {} for k, rows in changes.items())
            and not offer.get("school") and not offer.get("nickname") and not offer.get("readerOnly")):
        return []
    if any(not isinstance(e, dict) or not isinstance(e.get("kind"), str) or
           not isinstance(e.get("id"), str) or (e.get("value") is not None and not isinstance(e["value"], dict))
           for e in edits):
        raise CloudError("invalid")
    stamp = datetime.now(KST).strftime("%Y%m%d-%H%M%S-%f")
    backup = api.folder / ("recovery-vesper-" + stamp + ".calix")
    api.dispatch("backup.export", {"path":str(backup)})
    if not backup.exists() or not backup.stat().st_size:
        raise CloudError("local")
    task_lists = [e for e in edits if e["kind"] == "setting" and e["id"] == "task_lists"]
    result = wire.reconcile(api, offer, mobile=True, share_reader=positions,
                            workshop=installed(api), task_lists=task_lists)
    conflicts = result["conflicts"]
    health = snap.consent(store).get("health") is True
    conflicts.extend(apply_research(store,[e for e in edits if e["kind"]=="research"]))
    conflicts.extend(vesper_preferences.apply(api, [e for e in edits if e["kind"] == "setting" and e["id"] not in ("week_start", "task_lists")]))
    edits=[e for e in edits if e["kind"] not in ("research", "setting")]
    for edit in sorted(edits,key=mobile_order):
        kind, ident = edit["kind"], edit["id"]
        value, base = edit.get("value"),edit.get("base")
        key = "planner/"+kind+"/"+ident
        try:
            with store.db:
                if kind == "style":
                    if ident=="pet":
                        if not installed(api) or not value: raise ValueError()
                        from .focus import pet_preference, save_pet_preference
                        reward = api.focus.rewards()
                        old = pet_preference(
                            store.get_meta("focus_pet_appearance"), store.get_meta("focus_pet_pin"),
                            reward["earnedTier"], reward["grape"]
                        )
                        choice=value["choice"]
                        if choice!=old:
                            if base!=fingerprint(old): raise ValueError()
                            if not isinstance(choice,str) or (choice and choice not in api.focus.pet_appearances(reward["earnedTier"],reward["grape"])): raise ValueError()
                            save_pet_preference(store, choice, reward["earnedTier"])
                    continue  # Only staged after the mail has been validated.
                if kind == "finance":
                    _apply_ledger(store, ident, base, value)
                elif kind == "room":
                    from . import vesper_workshop
                    if not installed(api): raise ValueError()
                    vesper_workshop.apply(api, ident, value)
                elif kind=="rest" and value is not None:
                    apply_rest(store,ident,value)
                elif kind == "care":
                    planner._id(ident)
                    mark = "vesper_care_"+ident
                    if store.get_meta(mark) == "applied": continue
                    if store.get_meta(mark) or not value: raise ValueError()
                    if not installed(api) or value["day"] != planner.today_key():
                        raise ValueError()
                    action = {"feed":api.focus.feed,"water":api.focus.water,"pet":api.focus.pet}[value["action"]]
                    # A replay after a lost response must never charge twice.
                    count=value.get("count",1)
                    if type(count) is not int or not 1<=count<=1000000: raise ValueError()
                    store.set_meta(mark,"reserved")
                    if value["action"]=="feed": action(count)
                    else: action()
                    store.set_meta(mark,"applied")
                elif kind in ("enrollment","exam","examPlan"):
                    study_edit(store,kind,ident,base,value)
                else:
                    planner_edit(store,kind,ident,base,value,health)
        except (TypeError,ValueError,KeyError,OverflowError):
            conflicts.append(key)
    if installed(api): deposit(api)
    versions = receipt_versions(result, offer)
    if offer.get("recordFeedback") is True:
        versions.update(desk_receipts(store, response.get("edits", []), conflicts))
    if confirmed is not None:
        confirmed.update(versions)
    stored = {"conflicts": conflicts, "versions": versions} if versions else conflicts
    store.set_meta(marker, json.dumps(stored, separators=(",", ":")))
    return conflicts
