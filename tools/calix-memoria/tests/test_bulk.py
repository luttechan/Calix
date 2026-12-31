from test_memoria import book, local, Problem
import pytest


def test_literal_preview_undo_and_deduplicate_notes(book):
    b=book
    model=b.info["models"][1]["id"]
    b.save("front","Go $1 $1",model=model)
    ids=[x["id"] for x in b("search")["items"]]
    assert len(ids)==2
    p=b("plan",ids=ids,action="replaceField",source="$1",target="$2",field="Back")
    assert (p["count"],p["hits"])==(1,2)
    assert p["samples"]==[["Go $1 $1","Go $2 $2"]]
    b("apply",token=p["token"])
    assert b("edit",id=ids[0])["fields"][1]["value"]=="Go $2 $2"
    with pytest.raises(Problem):
        b("apply",token=p["token"])
    b("undo")
    assert b("edit",id=ids[0])["fields"][1]["value"]=="Go $1 $1"
    with pytest.raises(Problem):
        b("plan",ids=ids,action="replaceField",source="FRONT",target="",field="Front",case=False)
    with pytest.raises(Problem):
        b("plan",ids=ids,action="replaceField",source="FRONT",target="bad",field="missing")


def test_duplicates_and_tag_scope(book):
    b=book
    b.save()
    assert not b("duplicates",field="Front")["total"]
    b.save(b="의미",allowDuplicate=True)
    b.save("見物","구경")
    group=b("duplicates",field="Front",where={"deck":b.deck})
    assert group["total"]==1 and group["notes"]==2
    rows=b("search",advanced=True,q=group["items"][0]["query"])
    assert rows["total"]==2
    ids=[r["id"] for r in rows["items"]]
    for action,tags in (("addTags","시험::중간 단어"),("removeTags","시험")):
        p=b("plan",action=action,ids=ids,tags=tags)
        assert p["count"]==2
        if action=="removeTags":
            assert p["children"]==["시험::중간"]
        b("apply",token=p["token"])
    assert b("search",advanced=True,q="tag:시험")["total"]==0
    assert b("search",advanced=True,q="tag:단어")["total"]==2
    b("undo")
    assert b("search",advanced=True,q="tag:시험")["total"]==2
    for tags in ("*", "시험*", " ", "분류::", "t?"):
        with pytest.raises(Problem):
            b("plan",action="removeTags",ids=ids,tags=tags)


def test_scheduling_and_invalidation(book):
    b=book;c=b.lib.col
    for n in range(3):
        b.save("word"+str(n))
    ids=[x["id"] for x in b("search")["items"]]
    c.sched.suspend_cards([int(ids.pop())])
    p=b("plan",action="reposition",ids=ids,start=51,step=3)
    b("apply",token=p["token"])
    assert sorted(c.get_card(int(x)).due for x in ids)==[51,54]
    p=b("plan",action="setDue",ids=ids,days=7,resetInterval=True)
    b("apply",token=p["token"])
    assert all(c.get_card(int(x)).due==c.sched.today+7 for x in ids)
    pending=b("plan",action="forget",allMatches=True,search={},count=3)
    assert pending["count"]==2
    b("flag",ids=ids,flag=4)
    with pytest.raises(Problem):
        b("apply",token=pending["token"])
    pending=b("plan",action="forget",allMatches=True,search={},count=3)
    b("apply",token=pending["token"])
    assert all(c.get_card(int(x)).queue==0 for x in ids)
    assert len(c.find_cards("is:suspended"))==1
    b("undo")
    assert len(c.find_cards("is:review"))==2
