"""Offline moves between unrelated Windows profiles, with native Anki packages."""
import base64
from pathlib import Path
import pytest
from test_memoria import book, local, Problem, Library, Libraries
from test_portability import create_layout

PIXEL="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lEUAAAAASUVORK5CYII="


def pick(b,action,path,**data):
    return b.lib.execute(action,dict(session=b.lib.session,**data),path)


def test_full_collection_migration(book,tmp_path):
    b=book
    cid=create_layout(b)
    profile=b.lib.path
    media=profile.parent/"collection.media"
    assets={"_나의 글꼴.ttf":b"qa original font","_예문.png":base64.b64decode(PIXEL),"sample.ogg":b"audio from PC1"}
    for name,src in assets.items():
        (media/name).write_bytes(src)
    b.save("학습","연습 [sound:sample.ogg]")
    b("mark",ids=[cid],enable=True)
    q=b("start",deck=b.deck)
    c=q["card"]["id"]
    b("answer",rating=3,token=q["token"])
    history=b("cardHistory",id=c)
    assert history["reviews"]==1
    pack=tmp_path/"서재 전체.colpkg"
    assert pick(b,"exportCollection",pack)["count"]==2
    assert b("cardHistory",id=c)==history
    b.save("나중에 추가")
    with pytest.raises(Problem):
        pick(b,"exportCollection",pack)
    with pytest.raises(Problem):
        pick(b,"exportCollection",media/"잘못된 위치.colpkg")
    assert b("search")["total"]==3
    pc2=Library(Libraries(tmp_path/"다른 사용자"/"Local",[]))
    try:
        book2=pc2.execute("importCollection",{"name":profile.parent.name},pack)
        assert book2["score"]["unknown"]==1 and book2["score"]["total"]==2
        assert pc2.path!=profile
        assert pc2.execute("cardHistory",dict(session=pc2.session,id=c))==history
        assert pc2.execute("search",dict(session=pc2.session))["total"]==2
        target=Path(book2["profile"]["media"])
        assert target!=media
        for name,data in assets.items():
            assert (target/name).read_bytes()==data
        assert all(x["present"] for x in pc2.execute("styleFiles",dict(session=pc2.session)))
        front=pc2.execute("preview",dict(session=pc2.session,id=cid))["front"]
        assert not front["missing"] and "card-wrap" in front["html"] and pc2.session in front["html"]
        with pytest.raises(Problem):
            pc2.execute("importCollection",{"name":"overwrite"},pack)
    finally:
        pc2.close()
    assert b("search")["total"]==3
    assert (media/"_나의 글꼴.ttf").read_bytes()==assets["_나의 글꼴.ttf"]


def test_bad_collection_is_not_discovered(book,tmp_path):
    b=book
    b.save()
    b("close")
    broken=tmp_path/"broken.colpkg"
    broken.write_bytes(b"not a backup")
    for name in ("실패","..","../user"):
        with pytest.raises(Problem):
            pick(b,"importCollection",broken,name=name)
    assert len(b("libraries")["libraries"])==1
    assert b("open",id=b.info["profile"]["id"])["score"]["total"]==1


def test_selection_and_native_tsv_reimport(book,tmp_path):
    b=book
    b.save("문","door")
    b.save("입구","entrance")
    ids=[b("search")["items"][0]["id"]]
    path=tmp_path/"카드.tsv"
    assert pick(b,"exportCsv",path,selection=True,ids=ids,cards=True)["count"]==1
    assert pick(b,"exportSelection",tmp_path/"선택.apkg",ids=ids)["count"]==1
    tab=tmp_path/"노트.tsv"
    assert pick(b,"exportCsv",tab,deck=b.deck,html=True,guid=True)["count"]==2
    p=pick(b,"csvPreview",tab)
    assert p["byModel"] and p["byDeck"] and p["guid"]
    result=b("csvApply",token=p["token"],html=True)
    assert not result["added"] and result["total"]==2
    assert b("search")["total"]==2


def test_csv_mapping_and_stale_source(book,tmp_path):
    b=book
    data=tmp_path/"외국어.csv"
    data.write_text("#separator:comma\n#columns:word,description,tags\nforever,영원,한영\nfrance,프랑스,불어\n","utf-8")
    x=pick(b,"csvPreview",data)
    args=dict(deck=b.deck,model=b.model,columns=[1,2],tags=3)
    assert x["width"]==3 and x["labels"][-1]=="tags"
    with pytest.raises(Problem):
        b("csvApply",token=x["token"],**(args|dict(columns=[1,1])))
    data.write_text(data.read_text("utf-8").replace("영원","영원히"),"utf-8")
    with pytest.raises(Problem):
        b("csvApply",token=x["token"],**args)
    x=pick(b,"csvPreview",data)
    assert b("csvApply",token=x["token"],**args)["added"]==2
    rows=b("search",q="forever")["items"]
    assert rows[0]["second"]=="영원히" and rows[0]["tags"]==["한영"]
    with pytest.raises(Problem):
        b("csvApply",token=x["token"],**args)


def test_clipboard_and_image_occlusion(book):
    b=book
    out=b("pasteRich",html='<strong>글</strong><iframe></iframe><b onclick="evil()">자</b>')
    assert out=="<strong>글</strong><b>자</b>"
    with pytest.raises(Problem):
        b("pasteImage",data="ZGF0YQ==")
    markup=b("pasteImage",data=PIXEL)
    assert (Path(b.info["profile"]["media"])/markup["name"]).read_bytes()==base64.b64decode(PIXEL)
    m=next(x for x in b("maskModel")["models"] if x["occlusion"])
    form=b("edit",model=m["id"])
    fields=[""]*len(form["fields"])
    slots=form["masks"]
    fields[slots["image"]]=markup["markup"]
    fields[slots["header"]]="위치"
    fields[slots["shapes"]]=("{{c1::image-occlusion:rect:left=.2:top=.12:width=.5:height=.3:oi=1}}<br>"
                              "{{c2::image-occlusion:ellipse:left=.3:top=.4:rx=.2:ry=.15}}")
    note=b("save",deck=b.deck,model=m["id"],fields=fields,tags="그림")
    assert note["cards"]==2
    cards=b("search")["items"]
    assert len(cards)==2 and cards[1]["first"]=="위치"
    assert b("edit",id=cards[0]["id"])["masks"]["filename"]==markup["name"]
    assert "data-shape=" in b("preview",id=cards[0]["id"])["front"]["html"]
    assert len(b.lib.col.get_image_occlusion_note(int(note["id"])).note.occlusions)==2


def test_selected_package_restores_only_related_notes_and_media(book,tmp_path):
    b=book
    m=next(m for m in b.info["models"] if len(b.lib.col.models.get(int(m["id"]))["tmpls"])==2)
    root=Path(b.info["profile"]["media"])
    for name in ("_not-used.png","private.png","public.png"):
        (root/name).write_bytes(name.encode())
    b.save("private","<img src='private.png'>")
    b.save("public","<img src='public.png'>",model=m["id"])
    ids=[x["id"] for x in b("search",q="public")["items"]]
    assert len(ids)==2
    other=b("deckCreate",name="다른 덱")["id"]
    b("save",deck=other,model=b.model,fields=["other","hidden"],tags="")
    for kind,expected in ((True,2),(False,1)):
        path=tmp_path/f"선택{kind}.tsv"
        assert pick(b,"exportCsv",path,ids=ids,selection=True,cards=kind)["count"]==expected
        text=path.read_text("utf8")
        assert "public" in text and "private" not in text and "hidden" not in text
    path=tmp_path/"다른 덱.tsv"
    assert pick(b,"exportCsv",path,deck=other)["count"]==1
    assert "private" not in path.read_text("utf8") and "hidden" in path.read_text("utf8")
    path=tmp_path/"선택.apkg"
    assert pick(b,"exportSelection",path,ids=ids[:1],media=True)["count"]==1
    p=Library(Libraries(tmp_path/"pc2",[]))
    try:
        new=p.execute("create",dict(name="secondary"))
        assert p.execute("importPackage",dict(session=p.session),path)["count"]==2
        assert {x.name for x in Path(new["profile"]["media"]).iterdir()}=={"public.png"}
        assert p.execute("search",dict(session=p.session,q="public"))["total"]==2
        assert p.execute("search",dict(session=p.session))["total"]==2
    finally:
        p.close()


def test_fresh_pc_opens_official_anki_without_changing_profile(local,monkeypatch):
    import handoff
    calls=[]
    monkeypatch.setattr(handoff,"official_app",lambda:None)
    with pytest.raises(Problem):
        local.execute("startAnki",{})
    monkeypatch.setattr(handoff,"official_app",lambda:"official")
    monkeypatch.setattr(handoff,"launch",lambda *a:calls.append(a))
    local.execute("startAnki",{"path":"other"})
    assert calls==[("official",)] and not local.execute("libraries",{})["libraries"]
    local.execute("create",{"name":"already open"})
    with pytest.raises(Problem):
        local.execute("startAnki",{})
    assert calls==[("official",)]
