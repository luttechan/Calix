"""Exercise original Anki files both through Memoria and with Anki's own API."""
from __future__ import annotations
import time
from test_memoria import local, book, Problem
import pytest
from anki.collection import Collection


def test_decks_across_anki(book):
    b=book
    b.save()
    sub=b("deckCreate",name="언어::제1과::발음")["id"]
    data=b("deckInfo",deck=b.deck)
    assert data["cards"]==1 and data["children"]==1
    b("deckSave",deck=b.deck,version=data["version"],name="학교::문학",desc="편집한 설명")
    with pytest.raises(Problem):
        b("deckRemove",deck=b.deck,version=data["version"],name="언어::제1과")
    home=b.info["profile"]
    path=b.lib.path
    b("close")
    c=Collection(str(path))
    try:
        assert c.decks.get(int(sub))["name"]=="학교::문학::발음"
        deck=c.decks.get(int(b.deck))
        assert deck["desc"]=="편집한 설명"
        c.decks.rename(int(sub),"학교::문학::말하기")
    finally:
        c.close()
    assert any(d["name"]=="학교::문학::말하기" for d in b("open",id=home["id"])["decks"])
    data=b("deckInfo",deck=b.deck)
    ident=b("deckClone",deck=b.deck,version=data["version"],name="복사")["id"]
    assert b("deckInfo",deck=ident)["cards"]==0
    b("deckRemove",deck=b.deck,version=data["version"],name="학교::문학")
    assert b("overview")["score"]["total"]==0
    b("undo")
    assert b("overview")["score"]["total"]==1


def test_fsrs_and_anki_interop(book):
    b=book
    for n in range(9):
        b.save("単語"+str(n))
    p=b("deckOptions",deck=b.deck)
    args=dict(deck=b.deck,version=p["version"],preset=p["current"])
    before=b.lib.col.db.all("select id,due,ivl from cards")
    for name in ("memoryFit","memoryEvaluate"):
        assert not b(name,**args)["enough"]
    costs=b("memoryWork",**args)["cost"]
    assert all(str(i) in costs for i in range(70,100))
    assert costs["97"]>costs["85"]
    result=b("memorySimulate",**args,percent=90,days=30)
    assert len(result["new"])==len(result["reviews"])==len(result["seconds"])==30
    assert sum(result["new"])==9
    suggestion=b("memoryTarget",**args,percent=90,days=90)
    assert 70<=suggestion["target"]<=99
    assert before==b.lib.col.db.all("select id,due,ivl from cards")
    b("saveOptions",**args,fsrs=True,copy=True,name="어휘용",changes={"new_per_day":5,
      "desired_retention":.91,"learn_steps":[1.0,5.0],"bury_reviews":True,"show_timer":True,"review_order":3},
      limits={"desired_retention":.92,"review":100})
    p2=b("deckOptions",deck=b.deck)
    assert p2["fsrs"] and p2["current"]!=p["current"]
    assert p2["limits"]["desired_retention"]==pytest.approx(.92)
    with pytest.raises(Problem):
        b("saveOptions",**args,changes={"new_per_day":0})
    q=b("start",deck=b.deck)
    b("answer",token=q["token"],rating=4)
    first=b.lib.col.get_card(int(q["card"]["id"]))
    assert first.memory_state and first.memory_state.stability>0
    path=b.lib.path
    due=first.due
    b("close")
    c=Collection(str(path))
    try:
        cfg=c.decks.get_deck_configs_for_update(int(b.deck))
        assert cfg.fsrs and cfg.current_deck.limits.review==100
        assert c.get_card(first.id).due==due and c.get_card(first.id).memory_state==first.memory_state
        default=c.decks.get_config(1)
        others=c.decks.config_dict_for_deck_id(int(b.deck))
        assert default["new"]["perDay"]==20 and others["new"]["perDay"]==5
        assert others["new"]["delays"]==[1.0,5.0] and others["timer"]==1
        assert others["desiredRetention"]==pytest.approx(.91)
        others["new"]["perDay"]=17
        c.decks.update_config(others)
    finally:
        c.close()
    b("open",id=b.info["profile"]["id"])
    p3=b("deckOptions",deck=b.deck)
    assert next(e for e in p3["presets"] if e["name"]=="어휘용")["fields"]["new_per_day"]==17


def test_fit_with_real_review_sequence(book):
    b=book
    c=b.lib.col
    now=int(time.time()*1000)
    # Backdate actual test answers to give the optimizer separate review days.
    for i in range(8):
        b.save("文"+str(i))
    for n in range(8):
        q=b("start",deck=b.deck)
        b("answer",token=q["token"],rating=4)
    ids=c.db.all("select id,cid from revlog order by id")
    for i,(old,cid) in enumerate(ids):
        c.db.execute("update revlog set id=? where id=?",now-24*86400000+i*1000,old)
        for rep,days in enumerate((19,14,9,3)):
            c.db.execute("insert into revlog (id,cid,usn,ease,ivl,lastIvl,factor,time,type) values (?,?,?,?,?,?,?,?,?)",
                now-days*86400000+i*1000,cid,-1,(i+rep)%4+1,5,5,2500,5000,1)
    p=b("deckOptions",deck=b.deck)
    args=dict(deck=b.deck,version=p["version"],preset=p["current"])
    prior=c.db.all("select id,due,ivl from cards")
    fit=b("memoryFit",**args)
    assert fit["enough"] and fit["items"]>=8 and (fit["same"] or len(fit["params"])==21)
    result=b("memoryEvaluate",**args,weights=fit["params"])
    assert result["enough"] and result["loss"]>=0 and result["error"]>=0
    b("saveOptions",**args,fsrs=True,weights=fit["params"])
    assert b("deckOptions",deck=b.deck)["presets"][0]["weights"]==fit["params"]
    assert prior==c.db.all("select id,due,ivl from cards")


@pytest.mark.parametrize("changes",[{"new_per_day":-1},{"show_timer":"1"},{"reviews_per_day":1.5},
    {"learn_steps":[0]},{"desired_retention":1.1},{"review_order":55},{"other":"a"}])
def test_invalid_option_not_written(book,changes):
    b=book
    p=b("deckOptions",deck=b.deck)
    with pytest.raises(Problem):
        b("saveOptions",deck=b.deck,version=p["version"],preset=p["current"],changes=changes)
    assert b("deckOptions",deck=b.deck)==p


def test_filtered_study(book):
    b=book
    b.save()
    r=b("filterSave",name="오늘의 연습",reschedule=False,terms=[dict(search="tag:JLPT",limit=3,order=1)])
    d=r["id"]
    assert b("deckInfo",deck=d)["cards"]==1
    assert not b("filterInfo",deck=d)["reschedule"]
    b("deckEmpty",deck=d)
    assert b("deckInfo",deck=d)["cards"]==0
    b("deckRebuild",deck=d)
    assert b("deckInfo",deck=d)["cards"]==1
    assert b("deckInfo",deck=b.deck)["cards"]==0
    row=b("deckInfo",deck=d)
    b("deckRemove",deck=d,name=row["name"],version=row["version"])
    assert b("deckInfo",deck=b.deck)["cards"]==1


def test_styles_and_fields_round_trip(book):
    b=book
    b.save()
    p=b("modelInfo",model=b.model)
    assert p["count"]==1
    args=dict(**p, model=b.model)
    args["css"]=".card {font-size:26px; color: #315fd3;}"
    args["templates"][0]["front"]="<b>{{"+args["fields"][0]["name"]+"}}</b>"
    preview=b("modelPreview",**args)
    assert "辞書" in preview["front"]["html"] and "#315fd3" in preview["front"]["html"]
    assert b("modelInfo",model=b.model)["css"]!=args["css"]
    b("modelSave",**args)
    with pytest.raises(Problem):
        b("modelSave",**args)
    path=b.lib.path
    b("close")
    c=Collection(str(path))
    try:
        m=c.models.get(int(b.model))
        assert m["css"]==args["css"]
        assert m["tmpls"][0]["qfmt"]==args["templates"][0]["front"]
        m["css"]=".card {color: navy;}"
        c.models.update_dict(m)
    finally:
        c.close()
    b("open",id=b.info["profile"]["id"])
    t=b("modelInfo",model=b.model)
    assert t["css"]==".card {color: navy;}"
    t["fields"].append(dict(index=None,name="예문"))
    with pytest.raises(Problem):
        b("modelSave",model=b.model,**t)
    b("modelSave",model=b.model,structure=True,**t)
    t=b("modelInfo",model=b.model)
    assert t["fields"][-1]["name"]=="예문"
    b("modelClone",model=b.model,name="새 형식",version=t["version"])
    assert any(m["name"]=="새 형식" for m in b("overview")["models"])
    t["fields"].pop()
    with pytest.raises(Problem):
        b("modelSave",model=b.model,structure=True,**t)
    assert b("search")["items"][0]["first"]=="辞書"


def test_repeated_exam_does_not_write_schedule(book):
    b=book
    c=b.lib.col
    b.save()
    b.save("名前","이름")
    for _ in range(2):
        r=b("start",deck=b.deck)
        b("answer",token=r["token"],rating=4)
    assert b("start",deck=b.deck)["done"]
    for group in ["seen","today","ahead","week","all"]:
        page=b("examList",deck=b.deck,group=group)
        assert page["total"]==2
        assert all(x["last"] for x in page["items"])
    assert b("examList",deck=b.deck,group="new")["total"]==0
    before=[c.db.all("select * from "+t) for t in ("notes","cards","revlog")]
    r=b("examStart",deck=b.deck,count=2,group="today",goal=2,typed=True,reverse=True)
    assert r["card"]["second"] in r["front"]["html"]
    q=b("examGrade",token=r["token"],correct=False)
    with pytest.raises(Problem):
        b("examGrade",token=r["token"],correct=True)
    assert b("examGrade",token=q["token"],correct=True)["meter"]["missed"]==1
    q=b("examUndo")
    assert b("examGrade",token=q["token"],correct=True)["done"]
    q=b("examAgain",kind="wrong")
    assert q["meter"]["total"]==1
    q=b("examGrade",token=q["token"],correct=True)
    assert q["meter"]["unfinished"]==2
    q=b("examAgain",kind="next")
    while not q.get("done"):
        q=b("examGrade",token=q["token"],correct=True)
    assert q["meter"]["unfinished"]==0
    q=b("examAgain",kind="all")
    assert q["meter"]["total"]==2 and q["streak"]==0
    assert before==[c.db.all("select * from "+t) for t in ("notes","cards","revlog")]
    assert b("start",deck=b.deck)["done"]


def test_exam_scopes_and_limits(book):
    b=book
    for i in range(5):
        b.save("word "+str(i))
    p=b("examList",group="all",deck=b.deck,q="word")
    assert p["total"]==5
    ids=[x["id"] for x in p["items"]]
    row=b("examStart",deck=b.deck,ids=ids[:2],group="all",count=5,limit=1,shuffle=True)
    assert row["meter"]["total"]==1 and row["card"]["id"] in ids[:2]
    b("examEnd")
    with pytest.raises(Problem):
        b("examResume")
    with pytest.raises(Problem):
        b("examStart",group="today",count=5)
    b("apply",token=b("plan",action="suspend",ids=ids[:1])["token"])
    assert b("examList",group="all")["total"]==4
    assert b("examList",group="all",includeHidden=True)["total"]==5
