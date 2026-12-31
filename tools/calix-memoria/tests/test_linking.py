"""Two front ends share one real Anki collection. No second database writer."""
from pathlib import Path
import os
import sys

import pytest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"engine"))
from test_memoria import local, book
from library import Library, Libraries, Problem
from linking import Hosted, Service, detect, endpoint, failed, identifier, read_record


def test_only_current_profile_and_session(book,tmp_path):
    profile=book.lib.path
    host=Hosted(book.lib.libs,profile)
    def run(action,**args):
        return host.process(dict(action=action,args=args),book.lib.col)
    with pytest.raises(Problem):
        run("open",id="wrong")
    session=run("open",id=identifier(profile))
    assert session["live"]
    with pytest.raises(Problem):
        run("search",session="old")
    for cmd in ("close","create","sync","irisApply","choose","libraries","notices"):
        with pytest.raises(Problem):
            run(cmd,session=session["session"])
    assert Path(book.lib.col.media.dir())==profile.with_name("collection.media")
    assert book.lib.col.card_count()==0
    assert list((Path(session["profile"]["backup"])/"Anki").glob("*.colpkg"))


@pytest.mark.skipif(os.name!="nt",reason="Windows named pipes")
def test_two_clients_pipes_scheduler_and_invalidations(book):
    b=book
    b.save()
    c=b.lib.col
    path=b.lib.path
    libs=b.lib.libs
    host=Hosted(libs,path)
    def accept(req):
        try:
            return dict(ok=True,result=host.process(req,c))
        except Problem as exc:
            return failed(str(exc),exc.code)
    srv=Service(libs.root,path,accept)
    other=Library(Libraries(libs.root,[]))
    try:
        assert detect(other.libs,path)
        profile=next(i for i in other.execute("libraries",{})["libraries"] if i["id"]==identifier(path))
        assert profile["live"] and "secret" not in profile
        first=other.execute("open",dict(id=profile["id"]))
        assert first["live"] and other.col is None
        def run(action,**args):
            return other.execute(action,dict(session=first["session"],_generation=first["generation"],**args))
        row=run("search")["items"][0]
        run("mark",ids=[row["id"]],enable=True)
        assert c.get_note(int(row["nid"])).has_tag("Memoria::모름")
        data=run("edit",id=row["id"])
        run("deckCreate",name="새 학기")
        assert c.decks.id_for_name("새 학기")
        q=run("start",deck=b.deck)
        run("answer",token=q["token"],rating=3)
        assert c.get_card(int(q["card"]["id"])).reps==1
        b.save("空","하늘")
        assert run("liveRevision")!=first["generation"]
        with pytest.raises(Problem) as err:
            run("flag",ids=[row["id"]],flag=2)
        assert err.value.code=="changed"
        updated=run("overview")
        first.update(updated)
        assert first["score"]["total"]==2 and len(run("search")["items"])==2
        run("close")
        assert c.card_count()==2
        assert other.bridge is None
        other.execute("open",dict(id=profile["id"]))
        srv.stop()
        with pytest.raises(Problem) as err:
            other.execute("search",dict(session=other.session))
        assert err.value.code=="link"
        assert not endpoint(libs.root,path).exists()
        assert c.card_count()==2
    finally:
        if srv.active:
            srv.stop()
        other.close()


def test_bad_endpoint_is_ignored(tmp_path):
    f=tmp_path/"abc.json"
    for raw in ("", "[]",'{"protocol":1}',"X"*8193):
        f.write_text(raw)
        assert not read_record(f)
