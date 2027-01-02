from copy import deepcopy

from learning_calendar import checklist_store
from learning_calendar import vesper_cloud as phone
from learning_calendar import vesper_checklist as lists
from learning_calendar import vesper_records as wire
from learning_calendar.calix_cloud_client import fingerprint
from test_calix_cloud import UID, devices


def submit(api, version, old, new, tasks=None):
    edit = {"kind":"setting","id":"task_lists","base":fingerprint(old),"value":{"choice":new}}
    message = dict(offer=dict(changes={"task":tasks or {}}),edits=[edit])
    return phone.accept(api, message, version, UID)


def test_rename_and_tint_keep_task_identity(devices):
    pc = devices[0]
    repo = checklist_store.ChecklistStore(pc.store)
    repo.add(1,"독서")
    before = lists.snapshot(pc.store)
    task, = wire.scan(pc, ["task"])[0]["task"].items()
    key,row = task
    assert phone.capture(pc,{},[])["extra"]["sharedSettings"]["task_lists"]==before
    after=deepcopy(before)
    after["sections"][0]["name"]="개인 일정"
    after["statuses"][0].update(name="대기",color="#496F9A")
    after["statuses"].append(dict(id=6,kind="done",color="#FEB301",name="제출"))
    value=dict(row["value"],section="개인 일정",status="대기",statusColor="#496F9A",note="저녁에")
    assert submit(pc,1,before,after,{key:dict(base=row["revision"],value=value)})==[]
    result = wire.scan(pc, ["task"])[0]["task"]
    assert result[key]["value"] == value
    assert lists.snapshot(pc.store)==after
    checklist_store.validate_state(checklist_store.backup_state(pc.store))


def test_never_discard_in_use_lists_or_accept_partial_change(devices):
    pc = devices[0]
    repo = checklist_store.ChecklistStore(pc.store)
    section=repo.save_section("한자")
    repo.add(section,"상용한자")
    before=lists.snapshot(pc.store)
    for i in range(5):
        change=deepcopy(before)
        change["sections"][0]["name"]="일정"
        if i==0: change["sections"].pop()
        elif i==1: change["statuses"][0]["kind"]="done"
        elif i==2: change["statuses"][3]["color"]="gray"
        elif i==3: change["sections"].append(dict(name="empty",id=True))
        else: change["sections"][1]["name"]="일정"
        assert submit(pc,10+i,before,change)==["planner/setting/task_lists"]
        assert lists.snapshot(pc.store)==before
        assert repo.rows(section)[0]["title"]=="상용한자"
    repo.save_section("새 이름",section)
    changed = deepcopy(before)
    changed["sections"].pop()
    task="m:"+"f"*32
    result=submit(pc,17,before,changed,{task:{"value":{"title":"dup","section":"한자"}}})
    assert set(result)=={"planner/setting/task_lists","task/"+task}
    assert len(repo.sections())==2 and repo.sections()[-1]["name"]=="새 이름"


def test_restore_manual_after_cloud_trash_does_not_duplicate(devices):
    pc=devices[0]
    key="m:"+"c"*32
    def send(entry, base=None):
        result=wire.reconcile(pc,{"changes":{"task":{key:dict(base=base,value=entry)}}})
        assert not result["conflicts"]
        return result["records"]["task"].get(key,{}).get("revision")
    task={"title":"식단","section":"수업"}
    version=send(task)
    assert version
    assert not send(None,version)
    assert send(task)
    assert pc.store.db.execute("SELECT COUNT(*) FROM checklist_tasks WHERE title='식단'").fetchone()[0] == 1
