"""Integration tests. Only disposable collections, never the desktop user's profile."""
from pathlib import Path
import os
import json
import sys
import sqlite3
import shutil
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "engine"))
from library import Library, Libraries, Problem, UNKNOWN
from profiles import backup, identifier
from handoff import request_sync, ready_for_anki
from memoria_core import process


@pytest.fixture
def local(tmp_path):
    lib = Library(Libraries(tmp_path/"앱 & 자료", [tmp_path/"원본"/"Anki2"]))
    try:
        yield lib
    finally:
        lib.close()


@pytest.fixture
def book(local):
    def request(method, **params):
        return local.execute(method, dict(session=local.session, **params))
    info = request("create", name="한글 & ひらがな")
    request.info = info
    request.lib = local
    request.deck = request("deckCreate", name="언어::제1과")["id"]
    request.model = info["models"][0]["id"]

    def save(a="辞書", b="사전", tags="JLPT", model=None, **kwargs):
        return request("save", model=model or request.model, fields=[a,b], tags=tags, deck=request.deck, **kwargs)
    request.save = save
    return request


def test_profile_roundtrip_and_restore(book):
    b = book
    b.save()
    profile = b.info["profile"]
    before = b.lib.path
    assert b("libraries")["last"]==profile["id"]
    b("close")
    assert b("open", id=profile["id"])["score"]["total"]==1
    assert before==b.lib.path
    copies = list(Path(profile["backup"]).glob("*.anki2"))
    assert len(copies)==1
    with sqlite3.connect(copies[0]) as con:
        assert con.execute("select count(*) from notes").fetchone() == (1,)
    ready_for_anki(b.lib.libs, before)
    b("close")
    assert b.lib.execute("choose", {}, before.parent/"collection.media")["id"]==profile["id"]
    assert b.lib.execute("choose", {}, before.parent)["id"]==profile["id"]
    assert b.lib.execute("choose", {}, before)["id"]==profile["id"]


def test_custom_location_no_hidden_clone(book,tmp_path):
    b=book
    b.save()
    p=b.lib.path
    b("close")
    folder=tmp_path/"다른 드라이브 # 1"/"User 1"
    shutil.copytree(p.parent,folder)
    source=folder/"collection.anki2"
    profile=b.lib.execute("choose", {}, folder/"collection.media")
    assert b("open",id=profile["id"])["profile"]["path"]==str(folder)
    assert b.lib.path==source
    b.save("テスト","테스트")
    with pytest.raises(Problem,match="직접 연결"):
        ready_for_anki(b.lib.libs,source)
    b("close")
    assert b("open",id=identifier(p))["score"]["total"]==1
    b("close")
    assert b("open",id=identifier(source))["score"]["total"]==2


def test_official_desktop_can_read_new_profile(book,monkeypatch):
    monkeypatch.setenv("QT_QPA_PLATFORM","offscreen")
    a=pytest.importorskip("aqt.profiles")
    p=book.lib.path
    book("close")
    m=a.ProfileManager(p.parent.parent)
    r=m.setupMeta()
    try:
        assert not r.loadError and not r.firstTime
        assert m.profiles()==[p.parent.name]
        m.openProfile(p.parent.name)
        assert not m.invalid_profile_provided_on_commandline
        assert Path(m.collectionPath())==p
        assert m.profile["syncMedia"] and m.profile["autoSync"]
    finally:
        m.db.close()


@pytest.mark.parametrize("name", ["","  ", "..","x.","a/b","a:b","a\\b","addons21","_global","abc\nfoo"])
def test_bad_new_names(local,name):
    with pytest.raises(Problem):
        local.execute("create",dict(name=name))


def test_bad_collection_not_changed(local,tmp_path):
    p=tmp_path/"collection.anki2"
    p.write_bytes(b"bad data")
    row=local.execute("choose",{},p)
    with pytest.raises(Problem):
        local.execute("open",dict(id=row["id"]))
    assert p.read_bytes()==b"bad data"
    p.unlink()
    with pytest.raises(Problem):
        local.execute("open",dict(id=row["id"]))
    assert not p.exists()


def test_busy_and_switch(book):
    b=book
    other=Library(b.lib.libs)
    try:
        with pytest.raises(Problem) as caught:
            other.open(b.lib.path)
        assert caught.value.code=="busy"
        assert not other.col
        b.save()
        path=b.lib.path
        b("close")
        assert other.open(path)["score"]["total"]==1
        with pytest.raises(Problem):
            other.open(path)
    finally:
        other.close()


@pytest.mark.parametrize("deck_name", ["current", "filtered", "*", "시험*준비", "받아_쓰기"])
def test_deck_picks_are_literal_even_for_anki_search_keywords(book, deck_name):
    target = book("deckCreate", name=deck_name)["id"]
    child = book("deckCreate", name=deck_name + "::하위")["id"]
    similar = deck_name.replace("*", "A").replace("_", "B")
    other = book("deckCreate", name=similar + "::다른반" if similar != deck_name else "별도")["id"]
    for deck, word in ((target, "원본"), (child, "하위"), (other, "무관")):
        book("save", model=book.model, fields=[word, "설명"], deck=deck, tags="")
    book.lib.col.decks.select(int(other))
    for view in ["deck", "browse"]:
        result = book("search", deck=target, view=view)
        assert {row["first"] for row in result["items"]} == {"원본", "하위"}
        assert book("search", deck=target, view=view, q="무관")["total"] == 0


def test_deck_cards_include_hidden_reviewed_and_nested_without_counting_other_decks(book):
    b = book
    for n in range(18):
        b.save(a=f"문제 {n}")
    decks = b("overview")["decks"]
    parent = next(d for d in decks if d["short"] == "언어")
    sibling = b("deckCreate", name="언어::제2과")["id"]
    b("save", model=b.model, fields=["둘째", "형제"], deck=sibling, tags="")
    other = b("deckCreate", name="언어학")["id"]
    b("save", model=b.model, fields=["다른 덱", "제외"], deck=other, tags="")
    q = b("start", deck=b.deck)
    b("answer", token=q["token"], rating=4)
    reviewed = q["card"]["id"]
    remainder = [int(row["id"]) for row in b("search", deck=b.deck)["items"] if row["id"] != reviewed]
    b.lib.col.sched.suspend_cards(remainder[:2])
    b.lib.col.sched.bury_cards(remainder[2:4])
    b.lib.changed()
    for deck, n in [(parent["id"], 19), (b.deck, 18), (sibling, 1)]:
        result = b("search", deck=deck)
        assert result["total"] == n and result["limit"] == 50
        ids = []
        for offset in range(0, n, 8):
            page = b("search", deck=deck, offset=offset, view="deck")
            assert page["total"] == n and page["limit"] == 8 and page["offset"] == offset
            ids.extend(row["id"] for row in page["items"])
        assert ids == [row["id"] for row in result["items"]]
        assert (reviewed in ids) == (deck != sibling)
        assert b("search", deck=deck, offset=200, view="deck")["offset"] == (n-1)//8*8
    assert b("search", deck=b.deck, filter="suspended")["total"] == 2
    assert b("search", deck=b.deck, filter="buried")["total"] == 2
    assert next(d for d in b("overview")["decks"] if d["id"]==parent["id"])["total"] == 19


def test_multiple_restores_do_not_remove_first_backup(book,tmp_path):
    b=book
    b.save()
    path=b.lib.path
    b("close")
    folder=tmp_path/"recovery"
    originals=backup(path,folder)
    sentinel=folder/"my.archive"
    sentinel.write_text("keep")
    for _ in range(4): backup(path,folder)
    assert originals.exists() and len(list(folder.glob("before-*.anki2")))==3
    assert sentinel.read_text()=="keep"


def test_literal_and_advanced_search(book):
    b=book
    b.save("banana [1]", "달다")
    b.save("apple","Banana [1] * (fruit) 100%")
    b.save("복습","a+b?")
    assert b("search",q="banana",field="Back")["total"]==1
    assert b("search",q="banana")["total"]==2
    assert b("search",q="a+b?",field="Back")["total"]==1
    assert b("search",q="[1] * (",field="Back")["total"]==1
    assert b("search",q="tag:JLPT is:new",advanced=True)["total"]==3
    assert b("search",q="tag:JLPT")["total"]==0
    assert b("search",deck=b.deck,filter="new")["total"]==3
    with pytest.raises(Problem):
        b("search",q="(",advanced=True)


def test_paging_all_filtered_and_stale_count(book):
    for i in range(54): book.save("번호"+str(i))
    page=book("search",offset=50)
    assert len(page["items"])==4 and page["total"]==54
    with pytest.raises(Problem):
        book("mark",enable=True,allMatches=True,search={},count=53)
    assert book("mark",enable=True,allMatches=True,search={},count=54)["count"]==54
    assert book("search",filter="unknown")["total"]==54
    book("undo")
    assert book("search",filter="unknown")["total"]==0
    book("redo")
    assert book("search",filter="unknown")["total"]==54


def test_edit_duplicate_html_and_stale_form(book):
    b=book
    b.save()
    with pytest.raises(Problem) as caught: b.save()
    assert caught.value.code=="duplicate"
    b.save(allowDuplicate=True)
    cid=b("search")["items"][0]["id"]
    edit=b("edit",id=cid)
    assert edit["fields"][1]["value"]=="사전"
    change=dict(id=cid,version=edit["version"],fields=["辞書","<b>사전</b>"],tags="N4 단어")
    b("save",**change)
    assert b("edit",id=cid)["fields"][1]["value"]=="<b>사전</b>"
    with pytest.raises(Problem): b("save",**change)
    assert b("search",advanced=True,q="tag:N4")["total"]==1


def test_edit_reviewed_child_card_keeps_history_and_identity_after_reopening(book):
    note = book.save()
    parent = next(d["id"] for d in book("overview")["decks"] if d["short"] == "언어")
    q = book("start", deck=book.deck)
    book("answer", token=q["token"], rating=4)
    cid = book("search", deck=parent, view="deck")["items"][0]["id"]
    assert cid == q["card"]["id"]
    book("flag", ids=[cid], flag=2)

    def snapshot():
        db = book.lib.col.db
        return (
            db.all("select id, nid, did, ord, type, queue, due, ivl, factor, reps, lapses, flags from cards"),
            db.all("select * from revlog order by id"),
            db.all("select id, mid from notes"),
        )

    before = snapshot()
    assert all(len(rows) == 1 for rows in before)
    edit = book("edit", id=cid)
    assert edit["nid"] == note["id"] and edit["deck"] == book.deck
    changed = ["辞書（じしょ）", "사전<br>예문"]
    saved = book("save", id=cid, version=edit["version"], model=edit["model"],
                 fields=changed, tags="JLPT 단어", deck=edit["deck"])
    assert saved["id"] == edit["nid"] and saved["cards"] == 1
    book("close")
    book("open", id=book.info["profile"]["id"])
    assert snapshot() == before
    assert book("search", deck=parent, view="deck")["total"] == 1
    reopened = book("edit", id=cid)
    assert reopened["nid"] == edit["nid"]
    assert [field["value"] for field in reopened["fields"]] == changed
    assert set(reopened["tags"].split()) == {"JLPT", "단어"}


def test_paired_cards_share_unknown_tag_but_not_flags(book):
    b=book
    mid=next(m["id"] for m in b.info["models"] if "and reversed" in m["name"])
    b.save(model=mid)
    group=b("search")["items"]
    assert len(group)==2
    ids=[group[0]["id"]]
    b("mark",ids=ids,enable=True)
    assert b("search",filter="unknown")["total"]==2
    b("flag",ids=ids,flag=2)
    assert b("search",filter="flag")["total"]==1
    plan=b("plan",action="delete",ids=ids)
    assert plan["notes"]==1 and plan["count"]==2
    b("apply",token=plan["token"])
    assert b("search")["total"]==0
    b("undo")
    assert b("search")["total"]==2


@pytest.mark.parametrize("rating", [1,2,3,4])
def test_answer_native_state_and_replay_blocked(book,rating):
    b=book
    b.save()
    q=b("start",deck=b.deck)
    assert len(q["choices"])==4
    b("mark",ids=[q["card"]["id"]],enable=True)
    b("answer",token=q["token"],rating=rating)
    with pytest.raises(Problem):
        b("answer",token=q["token"],rating=rating)
    assert b("statistics")["days"][-1]["count"]==1
    assert b("overview")["score"]["done"]==1
    assert b("search",filter="miss")["total"]==int(rating==1)
    assert b.lib.col.db.scalar("select ease from revlog")==rating
    again=b("undo",review=True)
    assert again["card"]["id"]==q["card"]["id"]
    assert b.lib.col.db.scalar("select count(*) from revlog")==0


def test_unknown_drill_never_reschedules(book):
    b=book
    b.save()
    cid=b("search")["items"][0]["id"]
    b("mark",ids=[cid],enable=True)
    q=b("start",drill=True)
    assert q["mode"]=="drill" and q["card"]["unknown"]
    assert b("answer",token=q["token"],rating=4,mastered=True)["done"]
    assert b("search",filter="unknown")["total"]==0
    assert b("overview")["score"]["done"]==0
    assert b("search",filter="new")["total"]==1
    assert b.lib.col.db.scalar("select count(*) from revlog")==0


def test_due_only_postpone_undo_and_stale_token(book):
    b=book
    for i in range(5): b.save(str(i))
    c=b.lib.col
    ids=list(c.find_cards(""))
    c.sched.set_due_date(ids[:2],"0")
    c.sched.set_due_date(ids[2:3],"20")
    c.sched.suspend_cards(ids[1:2])
    plan=b("plan",ids=ids,action="postpone",days=3)
    assert (plan["selected"],plan["count"],plan["other"],plan["later"])==(5,1,3,1)
    assert c.get_card(ids[0]).due==c.sched.today
    b("apply",token=plan["token"])
    assert c.get_card(ids[0]).due==c.sched.today+3
    assert c.get_card(ids[1]).queue==-1
    assert c.get_card(ids[2]).due==c.sched.today+20
    assert c.get_card(ids[3]).queue==0
    with pytest.raises(Problem): b("apply",token=plan["token"])
    b("undo")
    assert c.get_card(ids[0]).due==c.sched.today
    plan=b("plan",ids=ids,action="postpone",days=3)
    b("mark",ids=[ids[0]],enable=True)
    with pytest.raises(Problem): b("apply",token=plan["token"])


def test_deck_move_bury_suspend(book):
    b=book
    b.save()
    cid=b("search")["items"][0]["id"]
    target=b("deckCreate",name="어려운 단어")["id"]
    b("deckRename",deck=target,name="다시 볼 것")
    for action, state in [("move","new"),("suspend","suspended"),("restore","new"),("bury","buried"),("unbury","new")]:
        plan=b("plan",action=action,ids=[cid],deck=target)
        b("apply",token=plan["token"])
        assert b("search",deck=target)["items"][0]["state"]==state


def test_cloze_and_type_in_answer(book):
    b=book
    cloze=next(m["id"] for m in b.info["models"] if m["name"]=="Cloze")
    typing=next(m["id"] for m in b.info["models"] if "type in" in m["name"])
    b.save("J'aime {{c1::Paris}}","France",model=cloze)
    b.save("일본 수도","도쿄",model=typing)
    rows=b("search")["items"]
    faces=[b("preview",id=r["id"]) for r in rows]
    assert any(f["expected"]=="도쿄" for f in faces)
    assert any("Paris" in f["back"]["html"] and "Paris" not in f["front"]["html"] for f in faces)


def test_media_attachments_and_import(book,tmp_path):
    b=book
    path=b.lib.path.parent/"collection.media"
    src=tmp_path/"collection.media"
    src.mkdir()
    (src/"안녕 hello.mp3").write_bytes(b"example")
    (src/"사진.png").write_bytes(b"photo")
    (src/"same.jpg").write_bytes(b"same")
    (path/"same.jpg").write_bytes(b"same")
    (path/"사진.png").write_bytes(b"preserve")
    (src/"no.exe").write_bytes(b"skip")
    (src/"empty.png").touch()
    (src/"sub").mkdir()
    (src/"sub"/"sub.jpg").write_bytes(b"skip")
    def select(action,p):
        return b.lib.execute(action,dict(session=b.lib.session),p)
    with pytest.raises(Problem): select("mediaPlan",path)
    opt=select("mediaPlan",src)
    assert [opt[k] for k in ("count","same","conflicts","skipped")]==[1,1,1,3]
    assert not (path/"안녕 hello.mp3").exists()
    result=b("mediaApply",token=opt["token"])
    assert result["done"] and result["copied"]==1
    assert (path/"안녕 hello.mp3").read_bytes()==b"example"
    assert (path/"사진.png").read_bytes()==b"preserve"
    with pytest.raises(Problem): b("mediaApply",token=opt["token"])
    sound=select("attach",src/"안녕 hello.mp3")
    image=select("attach",src/"사진.png")
    assert image["name"]!="사진.png"
    b.save("음성"+sound["markup"],image["markup"])
    q=b("start",deck=b.deck)
    assert "%20" in q["front"]["media"][0]["url"]
    assert "[anki:play:" not in q["front"]["html"] + q["back"]["html"]
    assert "memoria-media.localhost" in q["back"]["html"]
    assert not q["front"]["missing"]


def test_media_plan_refuses_changed_and_linked_inputs(book,tmp_path):
    folder=tmp_path/"기존 미디어"
    folder.mkdir()
    one=folder/"A.png"
    one.write_bytes(b"hello")
    two=folder/"B.png"
    two.write_bytes(b"x")
    link=folder/"not-an-image.mp3"
    os.link(two,link)
    plan=book.lib.execute("mediaPlan",dict(session=book.lib.session),folder)
    assert plan["count"]==1 and plan["skipped"]==2
    one.write_bytes(b"changed")
    result=book("mediaApply",token=plan["token"])
    assert result["errors"]==1 and result["copied"]==0


def test_apkg_with_media_review_and_tag(book,tmp_path):
    b=book
    photo=tmp_path/"일본.jpg"
    photo.write_bytes(b"jpg")
    media=b.lib.execute("attach",dict(session=b.lib.session),photo)
    b.save("日本",media["markup"])
    q=b("start",deck=b.deck)
    b("mark",ids=[q["card"]["id"]],enable=True)
    b("answer",token=q["token"],rating=4)
    out=tmp_path/"문자.apkg"
    b.lib.execute("exportPackage",dict(session=b.lib.session),out)
    with pytest.raises(Problem): b.lib.execute("exportPackage",dict(session=b.lib.session),out)
    b("close")
    b("create",name="복원")
    assert b.lib.execute("importPackage",dict(session=b.lib.session),out)["count"]==1
    assert b("overview")["score"]["unknown"]==1
    assert b("search")["items"][0]["reps"]==1
    assert (b.lib.path.parent/"collection.media"/"일본.jpg").read_bytes()==b"jpg"


def test_sanitized_card_no_remote_script(book):
    b=book
    b.save('test<script>alert(8)</script><img src="https://example.org/1" onerror="evil()"><iframe srcdoc="bad"></iframe>',
           '<img src="../secret.jpg"><img src="gone.png"><a href="file:///bad">링크</a>')
    q=b("start",deck=b.deck)
    assert not any(k in q["front"]["html"] for k in ["<script","example.org","onerror","iframe"])
    assert "file:///" not in q["back"]["html"] and "secret" not in q["back"]["html"]
    assert q["back"]["missing"]==["gone.png"]


def test_handoff_strict_active_profile(book):
    p=book.lib.path
    calls=[]
    def addon(cmd):
        calls.append(cmd)
        return {"getActiveProfile":p.parent.name,"getMediaDirPath":str(p.parent/"collection.media")}.get(cmd)
    assert request_sync(p,addon)=="sent" and calls[-1]=="sync"
    calls.clear()
    assert request_sync(p,lambda action:"wrong")=="mismatch"
    assert request_sync(p,lambda action: p.parent.name if action=="getActiveProfile" else "x")=="mismatch"
    assert request_sync(p,lambda cmd: 1/0)=="manual"
    assert not calls


def test_handoff_releases_lock_and_prevents_repeat(book,monkeypatch):
    import handoff
    b=book
    p=b.lib.path
    ran=[]
    monkeypatch.setattr(handoff,"official_app",lambda: p.parent/"Anki.exe")
    monkeypatch.setattr(handoff,"launch",lambda exe,path:ran.append((b.lib.col is None,path)))
    monkeypatch.setattr(handoff,"request_sync",lambda x:"sent")
    token=b("sync")["token"]
    assert ran==[(True,p)]
    assert b("syncCheck",token=token)["status"]=="sent"
    with pytest.raises(Problem): b("syncCheck",token=token)
    assert b("open",id=identifier(p))["profile"]["id"]==identifier(p)


def test_stale_session_and_invalid_requests(book):
    b=book
    req=dict(action="deckCreate",args=dict(session=b.lib.session,name="foo"))
    b("close")
    b("create",name="새 서재")
    assert process(b.lib,json.dumps(req))["code"]=="closed"
    assert not process(b.lib,b"unknown")["ok"]
    assert not process(b.lib,json.dumps(dict(action="shell",args=dict(session=b.lib.session))))["ok"]
