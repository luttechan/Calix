"""End-to-end research workspace tests. Only temporary, self-made documents are used."""
import base64
import json
from pathlib import Path
import shutil
import subprocess
import sys
import time

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "desktop"))
from engine_api import EngineAPI
from learning_calendar import planner, local_backup, cloud_snapshot, research, paper_library, secure_session


@pytest.fixture
def api(tmp_path):
    engine = EngineAPI(tmp_path / "profile")
    try:
        yield engine
    finally:
        engine.close()


@pytest.fixture
def run(api):
    owner = api.bootstrap()["plannerContext"]
    return lambda method, **options: api.dispatch("research." + method, {"context": owner, **options})


def ticket(api, folder, *, owner=None, issued=None):
    value = json.dumps(["calix.research.folder.1", owner or planner.context(api.store),
                        issued if issued is not None else int(time.time()), str(folder)])
    return secure_session._protect(value.encode()).hex()


def finish(run, job):
    for _ in range(500):
        progress = run("poll", **job)
        if progress["done"]:
            return progress
        time.sleep(.03)
    pytest.fail("scan stalled")


def project(run, **fields):
    return run("save", item=dict(kind="project", title="지역 도서관", **fields))


def test_records_revisions_and_atomicity(run, api):
    start = run("read")
    assert start == dict(entries=[], folders=[], files=[], job="", graduate=False)
    rec = project(run, day="2026-12-30", at="14:00", tags=["도서관", "조사", "조사"])
    assert rec["tags"] == ["도서관", "조사"]
    brief = run("brief")
    assert brief["upcoming"][0]["id"] == rec["id"] and "note" not in brief["upcoming"][0]
    paper = run("save", item=dict(kind="paper", title="문헌", doi="https://doi.org/10.1234/xx", year="2019",
                                  project=rec["id"], current=4, target=28, pinned=True))
    assert paper["doi"] == "10.1234/xx"
    work = run("save", item=dict(kind="task", project=rec["id"], title="문헌 읽기", links=[paper["id"]]))
    edited = run("save", item={**work, "status":"doing", "note":"첫 번째 분석"})
    with pytest.raises(ValueError):
        run("save", item=work)
    with pytest.raises(ValueError):
        run("batch", items=[{**edited, "status":"done"}, {**paper, "year":"NaN"}])
    assert edited in run("read")["entries"]
    for record in (rec, paper):
        saved = run("save", item={**record, "archived":True})
        with pytest.raises(ValueError, match="연결"):
            run("delete", id=saved["id"], rev=saved["rev"])
    with pytest.raises(ValueError):
        run("delete", id=edited["id"], rev=edited["rev"])
    old = run("save", item={**edited, "archived":True})
    assert run("delete", id=old["id"], rev=old["rev"])
    with pytest.raises(ValueError):
        run("save", item=edited)
    with pytest.raises(ValueError):
        run("read", context="0"*32)


def test_milestones_scoped_and_shared_notebook_survives_both_modes(api, run):
    current = api.dispatch("semester.configure", dict(year=2026,term=1))
    base = project(run)
    data = dict(kind="degree", title="과정", type="doctoral", target=48, current=21)
    with pytest.raises(ValueError):
        run("save", item=data)
    second = api.dispatch("semester.main", dict(previous=current,program="graduate",year=2026,term=1,create=True))
    assert run("read")["graduate"] and run("read")["credits"] == 0
    api.dispatch("grades.save",dict(title="문헌 조사",credits=2.5,grade="A+"))
    assert run("read")["credits"] == 2.5
    api.security.policy = {**api.security.policy, "grades": True}
    assert "credits" not in run("read")
    rows = run("batch", items=[data, dict(kind="requirement", title="연구 윤리"), dict(kind="chapter", title="서론")])
    with pytest.raises(ValueError):
        run("save", item=data)
    api.dispatch("semester.main", dict(previous=second,name=current))
    assert run("read")["entries"] == [base]
    with pytest.raises(ValueError):
        run("save", item={**rows[0], "archived":True})
    api.dispatch("semester.main", dict(previous=current,name=second))
    assert all(item in run("read")["entries"] for item in rows)


@pytest.mark.parametrize("bad", [
    {"title": ""}, {"kind": "other"}, {"doi":"https://example.invalid"}, {"day":"not-a-day"},
    {"day":"2026-02-29"}, {"at":"09:30"}, {"target":1.5}, {"current":-2}, {"archived":"yes"},
    {"tags":["tag"]*30}, {"links":["2"*64]}, {"project":"2"*32}, {"id":"2"*64},
    {"note":"\0"}, {"title":"aaa\nbbb"}, {"kind":"meeting","type":"fake"}, {"title":"a"*301},
])
def test_invalid_fields_never_commit(run, bad):
    with pytest.raises(ValueError):
        run("save", item=dict({"title":"첫 만남", "kind":"note"}, **bad))
    assert run("read")["entries"] == []


def test_backup_and_cloud_boundary(api, run, tmp_path):
    note = run("save", item=dict(kind="meeting",title="이론 세미나", action="표 보완", people="S", day="2027-03-03"))
    target = tmp_path / "memo.calix"
    api.dispatch("backup.export", {"path":str(target)})
    value = local_backup.read_backup(target)
    assert value["research"] == [note]
    assert "research" not in cloud_snapshot.capture(api.store, api)["records"]
    assert note["title"] not in json.dumps(cloud_snapshot.capture(api.store, api), ensure_ascii=False)
    project(run)
    local_backup.restore_backup(value, api.store, api.folder)
    assert run("read")["entries"] == [note]
    del value["research"]
    local_backup.restore_backup(value, api.store, api.folder)
    assert run("read")["entries"] == [note]
    with pytest.raises(ValueError):
        research.validate([note, note])


windows = pytest.mark.skipif(sys.platform != "win32", reason="local Windows folder picker")


@windows
def test_index_dedup_success_counts_relink_or_detach(api, run, tmp_path, monkeypatch):
    root = tmp_path / "my-library"
    child = root / "한글 파일"
    child.mkdir(parents=True)
    doc = child / "Data (2023).docx"
    doc.write_bytes(b"PK\x03\x04 test")
    duplicate = root / "other.docx"
    shutil.copy2(doc, duplicate)
    (root / "template.docx").write_bytes(b"not a document")
    (root / "old.lnk").write_bytes(b"")
    (root / "other.exe").write_bytes(b"")
    (root / "~$lock.docx").write_bytes(b"PK\x03\x04 lock")
    job = run("scan", ticket=ticket(api, root))
    assert run("read")["job"] == job["job"]
    assert finish(run,job) == dict(done=True,count=3,skipped=1)
    data = run("read")
    folder, = data["folders"]
    docinfo, = data["files"]
    assert docinfo["hits"] == 0 and len(docinfo["locations"]) == 2 and folder["count"] == 2
    ident = docinfo["id"]
    note = run("save", item=dict(id=ident, kind="paper", title="논문", note="다 읽음"))
    with pytest.raises(ValueError):
        run("scan", ticket=ticket(api,child))
    with pytest.raises(ValueError):
        run("open", id=ident, location=dict(root=folder["id"], name="other.exe"))
    def fail(path):
        raise OSError()
    with pytest.raises(ValueError):
        run("interpreter", id=ident, page=1)
    monkeypatch.setattr(paper_library, "_open", fail)
    with pytest.raises(ValueError):
        run("open",id=ident)
    calls = []
    monkeypatch.setattr(paper_library, "_open", calls.append)
    assert run("reveal",id=ident)
    assert run("read")["files"][0]["hits"] == 0
    assert run("open",id=ident)
    duplicate.unlink()
    assert run("open",id=ident)
    assert calls[-1] == doc
    assert run("brief")["recent"] == dict(id=ident,title="논문",kind="paper")
    assert run("read")["files"][0]["recentHits"] == 2
    new = root / "moved.docx"
    doc.rename(new)
    with pytest.raises(ValueError):
        run("open",id=ident)
    finish(run,run("scan",id=folder["id"]))
    data = run("read")
    assert data["files"][0]["id"] == ident and data["files"][0]["hits"] == 2
    target = tmp_path/"local.calix"
    api.dispatch("backup.export", {"path":str(target)})
    assert str(root.name) not in json.dumps(local_backup.read_backup(target),ensure_ascii=False)
    assert run("detach",id=folder["id"])
    assert not run("read")["files"] and run("read")["entries"] == [note] and new.is_file()
    finish(run,run("scan",ticket=ticket(api,root)))
    again, = run("read")["files"]
    assert again["hits"] == 2 and again["id"] == ident
    new.write_bytes(b"different")
    with pytest.raises(ValueError):
        run("open",id=ident)


@windows
def test_directory_picker_required_and_cancelled_work_is_discarded(api, run, tmp_path):
    root = tmp_path / "library"
    root.mkdir()
    for args in [dict(path=str(root)),dict(ticket="fake"),dict(ticket=ticket(api,root,owner="a"*32)),
                 dict(ticket=ticket(api,root,issued=1)),dict(ticket=ticket(api,api.folder)),
                 dict(ticket=ticket(api,root.anchor)),dict(ticket=ticket(api,tmp_path))]:
        with pytest.raises(ValueError):
            run("scan",**args)
    job = run("scan",ticket=ticket(api,root))
    with pytest.raises(ValueError):
        run("poll",job="0"*32)
    with pytest.raises(ValueError):
        run("scan",ticket=ticket(api,root))
    assert run("cancel",**job)
    with pytest.raises(ValueError):
        run("poll",**job)
    assert not run("read")["folders"]
    finish(run,run("scan",ticket=ticket(api,root)))
    root.rename(tmp_path / "disconnected")
    with pytest.raises(ValueError):
        finish(run,run("scan",all=True))
    assert len(run("read")["folders"]) == 1


@windows
def test_real_pdf_metadata_and_preview(api,run,tmp_path,monkeypatch):
    pytest.importorskip("PySide6.QtPdf")
    root = tmp_path / "Paper PDFs"
    root.mkdir()
    path = root/"연구계획 2026.pdf"
    subprocess.run([sys.executable,"-c", """
import sys
from PySide6.QtCore import QCoreApplication
from PySide6.QtGui import QPdfWriter,QPainter
app=QCoreApplication([])
pdf=QPdfWriter(sys.argv[1])
pdf.setTitle("Study Sample")
p=QPainter(pdf)
p.drawRect(10,10,100,100)
pdf.newPage()
p.drawRect(50,50,200,100)
p.end()
del p,pdf
""",str(path)],check=True)
    finish(run,run("scan",ticket=ticket(api,root)))
    paper, = run("read")["files"]
    assert paper["title"] == "Study Sample" and paper["yearHint"] == "2026" and paper["pages"] == 2
    preview = run("preview",id=paper["id"],page=2)
    for _ in range(300):
        result = run("page",**preview)
        if result["done"]:
            assert result["pages"] == 2 and result["page"] == 2
            assert base64.b64decode(result["png"]).startswith(b"\x89PNG")
            break
        time.sleep(.05)
    else:
        pytest.fail("preview stalled")
    assert run("read")["files"][0]["hits"] == 0

    for num in (1,2,2):
        token=run("preview",id=paper["id"],page=num)
        for _ in range(300):
            state=run('page',visit="a"*32,**token)
            if state["done"]:
                assert state["page"]==num
                from PySide6.QtGui import QImage
                image=QImage.fromData(base64.b64decode(state["png"]))
                assert not image.hasAlphaChannel()
                assert image.pixelColor(50,50).name()=="#ffffff"
                assert 1000 < image.height() <= 1680
                break
            time.sleep(.05)
        else:
            pytest.fail("tracked reader timed out")
    assert run("read")["files"][0]["hits"] == 1
    token=run("search_text",id=paper["id"],term="memory")
    for _ in range(300):
        state=run("matches",**token)
        if state["done"]:
            assert not state["matches"] and not state["truncated"]
            break
        time.sleep(.03)
    else:
        pytest.fail("search timed out")
    assert run("read")["files"][0]["hits"] == 1
    launched = []
    monkeypatch.setattr(paper_library, "_interpreter", lambda path, page: launched.append((path, page)))
    for bad in (dict(page=1), dict(path=str(path)), dict(id=paper["id"], page=True),
                dict(id=paper["id"], page=0), dict(id=paper["id"], page="1"),
                dict(id=paper["id"], location={"name": "other.pdf"})):
        with pytest.raises(ValueError):
            run("interpreter", **bad)
    assert not launched
    assert run("interpreter") and run("interpreter", id=paper["id"], page=2)
    assert launched == [(None, None), (path, 2)]
    assert run("read")["files"][0]["hits"] == 2
    with pytest.raises(ValueError):
        run("search_text",id=paper["id"],term="   ")


def test_search_text_excerpts_are_literal_korean_and_bounded():
    from engine_papers import _matches
    class Selection:
        def text(self):
            return "가나다 학습 \r\n (표본) A + B"
    class Paper:
        def pageCount(self):
            return 105
        def getAllText(self,index):
            return Selection()

    found = _matches(Paper(), "학습 (표본) a + b")
    assert len(found["matches"])==100 and found["truncated"]
    assert found["matches"][0]["page"]==1 and found["matches"][-1]["page"]==100
    assert _matches(Paper(), "A .* B")["matches"]==[]


@windows
def test_attach_moves_metadata_and_notes_without_overwriting_a_file(api, run, tmp_path):
    folder = tmp_path / "연구"
    folder.mkdir()
    file = folder / "논문.docx"
    file.write_bytes(b"PK\x03\x04 article text")
    finish(run, run("scan", ticket=ticket(api, folder)))
    indexed, = run("read")["files"]
    item = run("save", item=dict(kind="paper", title="직접 등록", doi="10.5555/import", pinned=True,
                                 tags=["실험"], note="기존 메모", current=3, target=8))
    note = run("save", item=dict(kind="note", title="읽기", links=[item["id"],indexed["id"]]))
    with pytest.raises(ValueError):
        run("attach", id=item["id"], rev="c"*32, digest=indexed["id"])
    assert item in run("read")["entries"]
    assert run("attach", id=item["id"], rev=item["rev"], digest=indexed["id"]) == indexed["id"]
    saved = {r["kind"]:r for r in run("read")["entries"]}
    assert len(saved) == 2 and saved["paper"]["id"] == indexed["id"]
    for k in ("title","pinned","current","target","note","tags","doi"):
        assert saved["paper"][k] == item[k]
    assert saved["note"]["links"] == [indexed["id"]] and saved["note"]["rev"] != note["rev"]
    with pytest.raises(ValueError):
        run("save",item=note)
    other = run("save", item=dict(kind="paper",title="다른 서지"))
    with pytest.raises(ValueError,match="이미 서지"):
        run("attach", id=other["id"], rev=other["rev"], digest=indexed["id"])
    assert other in run("read")["entries"] and file.read_bytes() == b"PK\x03\x04 article text"
    paper_library._remember(api.store, indexed["id"])
    paper_library._remember(api.store, indexed["id"])
    file.write_bytes(b"PK\x03\x04 new edition")
    finish(run,run("scan",all=True))
    changed, = run("read")["files"]
    assert changed["id"] != indexed["id"]
    paper_library._remember(api.store, changed["id"])
    run("attach", id=indexed["id"], rev=saved["paper"]["rev"],digest=changed["id"])
    view = run("read")
    assert view["files"][0]["hits"] == 3
    assert next(r for r in view["entries"] if r["id"]==note["id"])["links"] == [changed["id"]]
    assert file.read_bytes() == b"PK\x03\x04 new edition"


def test_summary_prioritizes_next_meeting_and_latest_overdue_task(run,monkeypatch):
    monkeypatch.setattr(planner, "today_key", lambda:"2026-08-16")
    for day in ("2026-01-01", "2026-08-14", "2026-08-02", "2026-08-16", "2026-08-19"):
        run("save",item=dict(kind="meeting",title="면담",day=day))
    assert [r["day"] for r in run("brief")["upcoming"]] == ["2026-08-16","2026-08-14"]


def file_ticket(api, path):
    value = json.dumps(["calix.research.file.1", planner.context(api.store), int(time.time()), str(path)])
    return secure_session._protect(value.encode()).hex()


def manuscript(*papers, source=""):
    return dict(source=source, groups=[
        dict(id="a"*32, name="참고문헌", role="cite", papers=list(papers)),
        dict(id="b"*32, name="검토 중", role="read", papers=[]),
    ])


@windows
def test_individual_document_grant_and_reference_survive_detaching_folder(api, run, tmp_path):
    root = tmp_path / "papers"
    root.mkdir()
    article = root / "자료 (2024).docx"
    article.write_bytes(b"PK\x03\x04 chosen")
    (root / "미선택.docx").write_bytes(b"PK\x03\x04 other")
    with pytest.raises(ValueError):
        run("scan",ticket=file_ticket(api, article))
    with pytest.raises(ValueError):
        run("scan",single=True,ticket=ticket(api, root))
    one = finish(run, run("scan", single=True, ticket=file_ticket(api, article)))
    item, = run("read")["files"]
    assert one["single"] and one["document"] == item["id"]
    assert len(item["locations"]) == 1 and run("read")["folders"] == []
    assert paper_library._resolve(api.store, {"id":item["id"]}) == article
    direct = item["locations"][0]["root"]
    work = project(run, manuscript=manuscript(item["id"]))
    finish(run, run("scan", ticket=ticket(api, root)))
    data = run("read")
    assert len(data["folders"]) == 1 and len(data["files"]) == 2
    same = next(p for p in data["files"] if p["id"] == item["id"])
    assert len(same["locations"]) == 1 and same["locations"][0]["directRoot"] == direct
    assert run("scan", single=True, ticket=file_ticket(api, article)) == {"existing":item["id"]}
    run("detach", id=direct)
    assert len(run("read")["files"]) == 2
    run("detach", id=data["folders"][0]["id"])
    assert run("read")["files"] == [] and article.exists()
    records = research.validate(research.export_local(api.store))
    assert work in records and any(r["title"] == article.stem and r["year"] == "2024" for r in records)
    assert "미선택" not in str(records) and str(tmp_path) not in str(records)


@windows
def test_manuscript_relinks_source_and_all_reference_groups(api, run, tmp_path):
    path = tmp_path / "원고.docx"
    path.write_bytes(b"PK\x03\x04 manuscript")
    key = finish(run, run("scan", single=True,ticket=file_ticket(api,path)))["document"]
    item = run("save",item=dict(kind="paper",title="원고",arxiv="2401.12345v3"))
    project(run, manuscript=manuscript(source=item["id"]))
    project(run, manuscript=manuscript(item["id"]))
    run("attach", id=item["id"],rev=item["rev"],digest=key)
    saved = run("read")["entries"]
    assert sum(key in research._related(r) for r in saved) == 2
    assert all(item["id"] not in str(r) for r in saved)
    assert research.validate(saved) == saved


def test_reference_groups_validate_backup_and_protect_referenced_records(run):
    paper = run("save", item=dict(title="논문",kind="paper"))
    relation = manuscript(paper["id"])
    relation["groups"].append(dict(id="d"*32,role="read",name="방법론",papers=[paper["id"]]))
    record = project(run, manuscript=relation)
    with pytest.raises(ValueError):
        research.validate([record])
    with pytest.raises(ValueError):
        project(run,manuscript=manuscript(record["id"]))
    with pytest.raises(ValueError):
        project(run,manuscript=manuscript(paper["id"], source=paper["id"]))
    with pytest.raises(ValueError):
        project(run,manuscript=manuscript("a"*32))
    relation["groups"][-1]["name"]="검토 중"
    with pytest.raises(ValueError):
        project(run,manuscript=relation)
    item = run("save",item={**paper,"archived":True})
    with pytest.raises(ValueError):
        run("delete",id=item["id"],rev=item["rev"])
    run("save", item={**record,"manuscript":manuscript()})
    assert run("delete",id=item["id"],rev=item["rev"])


def test_arxiv_search_pagination_cache_cancel_identity_and_scoped_open(run, api, monkeypatch):
    from learning_calendar import arxiv
    import webbrowser
    calls = []
    xml = b"""<feed xmlns="http://www.w3.org/2005/Atom" xmlns:x="http://arxiv.org/schemas/atom"
      xmlns:s="http://a9.com/-/spec/opensearch/1.1/"><s:totalResults>321</s:totalResults>
      <entry><id>http://arxiv.org/abs/1706.03762v7</id><title> Example </title>
      <author><name>Tester</name></author><published>2017-01-01</published>
      <category term="cs.CL"/><x:doi>10.1234/test</x:doi><summary>No attachments.</summary></entry></feed>"""
    def request(params, stop):
        calls.append(params)
        return arxiv.parse_feed(xml,params["start"])
    monkeypatch.setattr(arxiv, "fetch", request)
    def poll(job):
        for _ in range(100):
            res = run("arxiv_poll",**job)
            if res["done"]:
                return res
            time.sleep(.01)
        pytest.fail("arXiv search stalled")
    for i in range(2):
        result = poll(run("arxiv_search",q="paper search",field="ti",sort="submittedDate",start=10))
        assert result["total"] == 321 and result["start"] == 10
    assert calls == [dict(search_query="ti:paper AND ti:search",sortBy="submittedDate",
                          sortOrder="descending",start=10,max_results=10)]
    rec, = result["rows"]
    assert rec["author"] == "Tester" and rec["categories"] == ["cs.CL"] and rec["year"] == "2017"
    saved = run("save",item=dict(kind="paper",**rec))
    assert saved["arxiv"] == "1706.03762v7"
    with pytest.raises(ValueError):
        run("save",item={**rec,"kind":"paper","arxiv":"1706.03762"})
    stale = run("arxiv_search",q="x")
    new = run("arxiv_search",q="y")
    with pytest.raises(ValueError):
        run("arxiv_poll",**stale)
    run("arxiv_cancel",**new)
    with pytest.raises(ValueError):
        run("arxiv_poll",**new)
    urls=[]
    monkeypatch.setattr(webbrowser,"open",lambda url: urls.append(url) or True)
    run("arxiv_open",id=saved["arxiv"])
    assert urls == ["https://arxiv.org/abs/1706.03762v7"]
    for raw in ["x", "../", "1234.56789?xx", "http://other.invalid/"]:
        with pytest.raises(ValueError):
            run("arxiv_open",id=raw)
    arxiv.clear(api)
    assert not api.arxiv_cache


def test_arxiv_limits_and_identifier():
    from learning_calendar import arxiv
    assert arxiv.parameters({"q":"https://arxiv.org/pdf/1706.03762.pdf"})["id_list"] == "1706.03762"
    assert arxiv.parameters({"q":"arXiv:math.GT/0309136v2"})["id_list"] == "math.GT/0309136v2"
    assert arxiv.parameters({"q":'"deep learning"',"field":"abs"})["search_query"] == 'abs:"deep learning"'
    for options in [dict(q=" "),dict(q="a",start=1000),dict(q="https://elsewhere.invalid"),
                    dict(q="C:\\work\\dissertation.pdf"),dict(q="bad",field="id")]:
        with pytest.raises(ValueError):
            arxiv.parameters(options)
    with pytest.raises(ValueError):
        arxiv.parse_feed(b'<!DOCTYPE x><x/>')

@windows
@pytest.mark.parametrize("ext,data", [
    ("md", b"# Alpha\n\n## Section"),
    ("markdown", b"notes"),
    ("txt", b"notes"),
    ("docx", b"PK\x03\x04 word"),
    ("epub", b"PK\x03\x04 text"),
])
def test_interpreter_from_research_document(api, run, tmp_path, monkeypatch, ext, data):
    path = tmp_path / ("논문." + ext)
    path.write_bytes(data)
    item = finish(run, run("scan", single=True, ticket=file_ticket(api, path)))
    calls = []
    monkeypatch.setattr(paper_library, "_interpreter", lambda path, page: calls.append((path, page)))
    assert run("interpreter", id=item["document"])
    assert calls == [(path, None)]
    assert path.read_bytes() == data
