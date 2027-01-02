from learning_calendar import vesper_cloud as mobile
from learning_calendar import vesper_records as wire
from test_calix_cloud import UID, call, client, devices, login


def test_vesper_receipt_reflects_original_commit_not_later_pc_change(devices, monkeypatch):
    pc, _, _ = devices
    login(pc)
    box = {"revision": 0}

    def rpc(path, payload, bearer):
        assert bearer == "test-access"
        if path.endswith("mobile_read"):
            return box.copy()
        assert path.endswith("mobile_write")
        assert payload["p_expected"] == box["revision"]
        box.update(revision=box["revision"] + 1, side=payload["p_side"], body=payload["p_body"])
        return box["revision"]

    monkeypatch.setattr(client, "request", rpc)
    first = call(pc, "mobile", confirm=True)
    assert first["state"] == "mobileSaved"
    key = first["mobileKey"]
    workspace = mobile.unseal(box, key, UID)["workspace"]
    ident = "m:" + "a" * 32
    invalid = "m:" + "b" * 32
    item = dict(title="휴강일", section="수업", status="계획", done=False, statusColor="gray")
    message = dict(workspace=workspace, offer=dict(receipt="test-feedback", recordFeedback=True,
                   changes={"task":{ident:{"value":item},invalid:{"value":{"title":""}}}}))
    box.update(revision=2, side="vesper", body=mobile.seal(message, key, UID, "vesper", 2))
    assert call(pc, "mobile", confirm=True)["state"] == "mobileSaved"
    packet = mobile.unseal(box, key, UID)
    snapshot = packet["snapshot"]
    applied = snapshot["records"]["task"][ident]
    assert packet["acknowledged"] == "test-feedback"
    assert snapshot["conflicts"] == ["task/" + invalid]
    assert snapshot["commitVersions"] == {"task/" + ident:applied["revision"]}
    assert applied["value"]["statusColor"].startswith("#")

    with pc.store.db as db:
        db.execute("UPDATE checklist_tasks SET title=? WHERE title=?", ("수업 변경", item["title"]))
    assert call(pc, "mobile", confirm=True)["state"] == "mobileSaved"
    later = mobile.unseal(box,key,UID)
    assert later["snapshot"]["commitVersions"] == snapshot["commitVersions"]
    assert later["snapshot"]["records"]["task"][ident]["revision"] != applied["revision"]
    repeated = {}
    assert mobile.accept(pc,message,2,UID,confirmed=repeated)==["task/" + invalid]
    assert repeated == snapshot["commitVersions"]
    assert wire.scan(pc,("task",))[0]["task"][ident]["value"]["title"] == "수업 변경"


def test_vesper_conflict_receipts_skip_empty_or_ignored_records():
    packet = {"records":{"task":{}}, "conflicts":["task/refused"]}
    changes = {"task":{"refused":{},"deleted":{"value":None},"lost":{"value":{}}},
               "lesson":{"locked":{"value":None}}}
    assert mobile.receipt_versions(packet, {"changes":changes}) == {}
    assert mobile.receipt_versions(packet, {"recordFeedback":True,"changes":changes}) == {"task/deleted":""}


def test_linked_checklist_uses_event_values_and_restorable_identity(devices):
    from hashlib import sha256
    from learning_calendar import checklist_store
    from learning_calendar.models import Course, Event
    pc, _, _ = devices
    store = pc.store
    store.set_meta("canvas_user_id", "91")
    event = Event("assignment:42:4",42,"사회학","assignment","중간 보고서","2027-01-05T09:00:00Z",True)
    store.apply_batch([Course(42,"사회학")],{(42,"assignment"):[event]})
    ident = "canvas:42:assignment:4"
    key = "source:" + sha256(ident.encode()).hexdigest()
    value = dict(title=event.title,category="사회학",source=ident,status="완료",statusColor="green",
                 done=True,due=event.due_at,section="사회학",note="자료 조사")
    def send(base=None):
        return wire.reconcile(pc,dict(schoolOwner="91",schoolRevision=1,
                    changes={"task":{key:dict(value=value,base=base)}}))
    snap = send()
    assert not snap["conflicts"]
    row = snap["records"]["task"][key]
    assert row["value"]["title"] == event.title and row["value"]["done"]
    assert row["value"]["section"] == "수업" and row["value"]["due"] == event.due_at
    assert row["value"]["category"] == "사회학"
    checklist_store.validate_state(checklist_store.backup_state(store))
    dbrow = store.db.execute("SELECT * FROM checklist_tasks WHERE source_key=?", (event.key,)).fetchone()
    assert dbrow["id"] == "event:"+event.key and dbrow["title"] is None and dbrow["status_id"] is None
    value.update(note="설문 조사")
    assert not send(row["revision"])["conflicts"]
    store.apply_batch([Course(42,"사회학")],{(42,"assignment"):[
        Event(event.key,42,"사회학","assignment","기말 보고서",event.due_at,False)]})
    result = wire.scan(pc, ["task"])[0]["task"][key]["value"]
    assert result["title"] == "기말 보고서" and not result["done"] and result["note"] == "설문 조사"
    assert checklist_store.ChecklistStore(store).import_events(store.events()) == 0


def test_stored_canvas_import_retains_default_title(devices):
    from learning_calendar import checklist_store
    from learning_calendar.models import Course, Event
    pc, _, _ = devices
    store=pc.store
    event=Event("assignment:42:89",42,"민법","assignment","발표",None,False)
    store.apply_batch([Course(42,"민법")],{(42,"assignment"):[event]})
    checklist_store.ChecklistStore(store).import_events(store.events())
    tasks=wire.scan(pc, ["task"])[0]["task"]
    assert any(c["value"]["title"] == "발표" and c["value"]["category"] == "민법" for c in tasks.values())


def test_edit_during_sync_uses_exact_planner_revision_even_after_a_retry(devices):
    pc, _, _ = devices
    login(pc)
    ident = "3" * 32
    key = "memo/" + ident
    accepted_key = "planner/" + key
    offer = dict(receipt="desk-1", recordFeedback=True, changes={})
    message = dict(offer=offer, edits=[dict(kind="memo", id=ident, value=dict(text="first", pinned=False))])
    first = {}
    assert mobile.accept(pc, message, 2, UID, confirmed=first) == []
    assert set(first) == {accepted_key}
    assert first[accepted_key] == mobile.capture(pc, {}, [])["versions"][key]
    with pc.store.db:
        mobile.planner_edit(pc.store, "memo", ident, first[accepted_key], dict(text="another edit"), False)
    second = mobile.capture(pc, {}, [])["versions"][key]
    assert first[accepted_key] != second
    again = {}
    assert mobile.accept(pc, message, 2, UID, confirmed=again) == []
    assert again == first
    message["edits"][0].update(base=first[accepted_key], value=dict(text="late phone edit"))
    refused = {}
    assert mobile.accept(pc, message, 4, UID, confirmed=refused) == [accepted_key]
    assert not refused
    message["edits"][0].update(base=second, value=None)
    removed = {}
    assert mobile.accept(pc, message, 6, UID, confirmed=removed) == []
    assert removed == {accepted_key: ""}
