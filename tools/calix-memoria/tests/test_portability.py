"""Two independent Anki roots with the same relative template resources."""
from pathlib import Path
import shutil
import sys

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "engine"))
from library import Library, Libraries, Problem
from mediafiles import face
from test_memoria import book, local


def create_layout(b):
    model=b.lib.col.models.get(int(b.model))
    front,back=[f["name"] for f in model["flds"]]
    model["css"]='@font-face{font-family:Study;src:url("_나의%20글꼴.ttf")} #qa .word {font-family:Study;}'
    model["tmpls"][0]["qfmt"]=(
        '<main id="content" class="card-wrap" dir="auto"><nav><button aria-controls="hint" data-scale="03">'
        '<svg viewBox="0 0 24 24"><path stroke="currentColor" d="M1 1l5 0"/></svg>읽기</button></nav>'
        '<div class="word">{{'+front+'}}</div><p id="hint" hidden>힌트</p>'
        '<input type="range" value="0.5" min="0" max="1" step="0.1"></main>'
    )
    model["tmpls"][0]["afmt"]='{{FrontSide}}<h2>{{'+back+'}}</h2><img src="_예문.png">'
    b.lib.col.models.update_dict(model)
    b.save("勉強","공부")
    return b("search")["items"][0]["id"]


def test_active_collection_not_the_other_pc(book,tmp_path):
    cid=create_layout(book)
    media=book.lib.path.parent/"collection.media"
    for n in ["_나의 글꼴.ttf","_예문.png","extra.ogg"]:
        (media/n).write_bytes(b"from-pc-a")
    a=book("preview",id=cid)
    assert a["base"] in a["front"]["html"]
    assert 'viewBox="0 0 24 24"' in a["front"]["html"]
    assert 'data-scale="03"' in a["front"]["html"]
    assert all(x["present"] for x in book("styleFiles"))
    source=book.lib.path
    book("close")
    root=tmp_path/"different letter"/"경로가 다른 새 PC"/"Anki2"
    other=root/"대학생"/"collection.anki2"
    other.parent.mkdir(parents=True)
    shutil.copyfile(source,other)
    libs=Libraries(tmp_path/"app2",[root])
    lib=Library(libs)
    try:
        choice=lib.execute("libraries",{})["libraries"][0]
        assert choice["path"]==str(other.parent)
        assert lib.execute("choose",{},root.parent)["id"]==choice["id"]
        lib.execute("open",dict(id=choice["id"]))
        def run(action,**args):
            return lib.execute(action,dict(session=lib.session,**args))
        missing=run("styleFiles")
        assert {r["name"] for r in missing if not r["present"]}=={"_나의 글꼴.ttf","_예문.png"}
        destination=Path(lib.col.media.dir())
        local_file=destination/"_예문.png"
        local_file.write_bytes(b"pc-b-photo")
        draft=run("preview",id=cid)
        assert draft["base"]!=a["base"]
        assert draft["front"]["missing"]==["_나의 글꼴.ttf"]
        with pytest.raises(Problem):
            lib.execute("preview",dict(id=cid,session=a["base"].strip("/").split("/")[-1]))
        plan=lib.execute("mediaPlan",dict(missing=True,session=lib.session),media)
        assert plan["count"]==1 and not (destination/"extra.ogg").exists()
        result=run("mediaApply",token=plan["token"])
        assert result["copied"]==1 and result["renamed"]==0
        assert (destination/"_나의 글꼴.ttf").read_bytes()==b"from-pc-a"
        assert local_file.read_bytes()==b"pc-b-photo"
        assert all(r["present"] for r in run("styleFiles"))
        after=run("preview",id=cid)
        assert after["front"]["html"].replace(after["base"],a["base"])==a["front"]["html"]
        assert not after["back"]["missing"]
        assert lib.execute("choose",{},destination)["id"]==choice["id"]
    finally:
        lib.close()


def test_custom_profile_root_and_ambiguous_choices(book,tmp_path):
    b=book
    b.save()
    f=b.lib.path
    b("close")
    direct=Libraries(tmp_path/"custom-account",[f.parent])
    assert len(direct.list()["libraries"])==1
    other=f.parent.parent/"두 번째 서재"
    other.mkdir()
    shutil.copyfile(f,other/"collection.anki2")
    profiles=b.lib.execute("choose",{},other.parent)["profiles"]
    assert len({p["id"] for p in profiles})==2
    assert b.lib.col is None


def test_urls_resolved_only_against_current_profile(tmp_path):
    media=tmp_path/"collection.media"
    media.mkdir()
    (media/"사진 이미지.png").write_bytes(b"pixels")
    base="http://memoria-media.localhost/one/"
    src=r'<img src="C:\Old PC\Anki2\user\collection.media\사진%20이미지.png">'
    r=face(src+'<img src="../사진 이미지.png"><a href="https://example.org">a</a>', [], media,base)
    assert r["html"].count(base)==1
    assert "Old PC" not in r["html"] and "example.org" not in r["html"]
    assert "사진 이미지.png" not in r["html"]

def test_css_and_missing_formats_use_current_profile(tmp_path):
    base="http://memoria-media.localhost/token/"
    (tmp_path/"_한글.ttf").write_bytes(b"test")
    (tmp_path/"_style.css").write_text("""
    @font-face {font-family:review;src:url('_missing.woff2') format('woff2'),url('_한글.ttf')}
    """,encoding="utf-8")
    result=face('<link rel="stylesheet" href="./_style.css"><link rel="stylesheet" href="_absent.css">',[],tmp_path,base)
    assert result["missing"]==["_absent.css","_missing.woff2"]
    assert result["html"].count(base)==1 and ".ttf" in result["html"]
    assert "local(" in result["html"] and "_missing.woff2" not in result["html"]


def test_nested_css_after_pc_change_and_missing_only_import(book,tmp_path):
    b=book
    m=b.lib.col.models.get(int(b.model))
    m["css"]='@import url("_first.css?v=6");'
    m["tmpls"][0]["qfmt"]+='<img srcset="_small.jpg 1x, _large.jpg 2x"><video poster="_poster.png"></video>'
    b.lib.col.models.update_dict(m)
    b.save()
    cid=b("search")["items"][0]["id"]
    remote=tmp_path/"PC1"/"collection.media"
    remote.mkdir(parents=True)
    for name in ["_other.jpg","_small.jpg","_large.jpg","_poster.png","_test.woff2"]:
        (remote/name).write_bytes(name.encode("ascii"))
    (remote/"_first.css").write_text('@import "_more.css";',encoding="utf-8")
    (remote/"_more.css").write_text('@import "_first.css"; @font-face{font-family:X;src:url("_test.woff2")}',encoding="utf-8")
    active=b.lib.path.parent/"collection.media"
    def missing():
        return {x["name"] for x in b("styleFiles") if not x["present"]}
    assert missing()=={"_small.jpg","_large.jpg","_poster.png","_first.css"}
    plan=b.lib.execute("mediaPlan",dict(session=b.lib.session,missing=True),remote)
    assert plan["count"]==6
    assert b("mediaApply",token=plan["token"])["copied"]==6
    assert not missing() and not (active/"_other.jpg").exists()
    item=b("preview",id=cid)
    assert item["front"]["html"].count(item["base"])==4
    assert not item["front"]["missing"]
    (active/"_test.woff2").unlink()
    assert missing()=={"_test.woff2"}
    assert b("preview",id=cid)["front"]["missing"]==["_test.woff2"]


def test_windows_and_environment_discovery(book,tmp_path,monkeypatch):
    import memoria_core
    b=book
    b.save()
    db=b.lib.path
    b("close")
    for typ in ["AppData", "Custom"]:
        roaming=tmp_path/typ/"Roaming"
        local=tmp_path/typ/"Local"
        root=roaming/"Anki2" if typ=="AppData" else tmp_path/typ/"특별한 경로"
        target=root/"학습자"/"collection.anki2"
        target.parent.mkdir(parents=True)
        shutil.copyfile(db,target)
        monkeypatch.setenv("LOCALAPPDATA",str(local))
        monkeypatch.setenv("APPDATA",str(roaming))
        if typ=="Custom":
            monkeypatch.setenv("ANKI_BASE",str(root))
        else:
            monkeypatch.delenv("ANKI_BASE",raising=False)
        lib=memoria_core.local()
        entries=lib.execute("libraries",{})["libraries"]
        assert len(entries)==1 and entries[0]["media"]==str(target.parent/"collection.media")
        lib.close()


def test_iris_assets_are_isolated_from_personal_styles(book,tmp_path):
    b=book
    create_layout(b)
    c=b.lib.col
    m=next(x for x in b.info["models"] if len(c.models.get(int(x["id"]))["tmpls"])==2)
    model=c.models.get(int(m["id"]))
    model["tmpls"][0]["qfmt"]='<div class="iris-deck">'+model["tmpls"][0]["qfmt"]+"</div>"
    model["css"]='@font-face{font-family:Deck;src:url("_studio.woff2")}'
    c.models.update_dict(model)
    b.save("study","공부",model=m["id"])
    assert {x["name"] for x in b("styleFiles",iris=True)}=={"_studio.woff2"}
    other=tmp_path/"PC1"/"collection.media"
    other.mkdir(parents=True)
    for filename in ("_나의 글꼴.ttf","_studio.woff2","_예문.png","audio.wav"):
        (other/filename).write_bytes(b"fixture")
    p=b.lib.execute("mediaPlan",dict(session=b.lib.session,iris=True,missing=True),other)
    assert p["count"]==1
    assert b("mediaApply",token=p["token"])["copied"]==1
    assert {f.name for f in Path(b.info["profile"]["media"]).iterdir()}=={"_studio.woff2"}
    assert {x["name"] for x in b("styleFiles") if not x["present"]}=={"_나의 글꼴.ttf","_예문.png"}
    assert all(x["present"] for x in b("styleFiles",iris=True))
