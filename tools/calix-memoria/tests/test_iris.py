"""No network, executable launches or desktop profile access in these tests."""
from contextlib import nullcontext
import hashlib
import threading
import time

import pytest
from test_memoria import book, local, Problem
import irisdeck as iris


def catalog():
    return {kind:dict(size=2048,version=iris.FLOOR[kind],blob="c"*40) for kind in iris.FILES}


def test_expected_files_and_monotonic_versions():
    page="".join(f'<a href="{filename}?v={iris.FLOOR[kind]}"></a>' for kind,filename in iris.FILES.items())
    files=[dict(type="file",name=name,sha="c"*40,size=2048) for name in iris.FILES.values()]
    assert iris.published(page,files)==catalog()
    for bad in (page+page,page.replace("5.2.1","4.9"),page.replace("iris.exe","other.exe"),page.replace("5.2","5.xyz")):
        with pytest.raises(Problem):
            iris.published(bad,files)
    with pytest.raises(Problem):
        iris.published(page,files[1:])


def test_delivery_checks_matching_studio_build(monkeypatch):
    monkeypatch.setattr(iris,"client",lambda:nullcontext(None))
    a=b"MZ"+bytes(2046)
    b=b"MZ"+b"B"*2046
    monkeypatch.setattr(iris,"fetch",lambda *args,**kwargs:b if kwargs.get("raw") else a)
    with pytest.raises(Problem):
        iris.get_verified("personal",catalog()["personal"],None)
    monkeypatch.setattr(iris,"fetch",lambda *args,**kwargs:a)
    assert iris.get_verified("public",catalog()["public"],None)==(a,hashlib.sha256(a).hexdigest())
    with pytest.raises(Problem):
        iris.get_verified("new",catalog()["new"],None)


def setup(b):
    did=b("deckCreate",name=iris.TARGET)["id"]
    b("save",deck=did,model=b.model,fields=["test","시험"],tags="")
    b.lib.iris.feed="ready"
    b.lib.iris.published=catalog()


def download(monkeypatch,b,kind):
    payload=b"MZ"+bytes(2046)
    monkeypatch.setattr(iris,"get_verified",lambda *a:(payload,hashlib.sha256(payload).hexdigest()))
    b("irisGet",kind=kind,blob="c"*40)
    for _ in range(500):
        if b("irisStatus")["job"]["state"]!="loading":
            break
        time.sleep(.01)
    job=b.lib.iris.job
    assert job["state"]=="ready"
    return job


@pytest.mark.parametrize("kind",["public","personal"])
def test_installer_survives_collection_close(book,monkeypatch,kind):
    b=book
    setup(b)
    with pytest.raises(Problem):
        b("irisGet",kind="new",blob="c"*40)
    job=download(monkeypatch,b,kind)
    exe=job["path"]
    source=b.lib.path

    class Child:
        rc=None

        def poll(self):
            return self.rc

    child=Child()
    def launch(path,db):
        assert db==source and path==exe and exe.is_file() and b.lib.col is None
        return child
    monkeypatch.setattr(iris,"run_installer",launch)
    with pytest.raises(Problem):
        b("irisApply",kind=kind,token="old",launch=True)
    assert b("irisApply",kind=kind,token=job["token"],launch=True)["launched"]
    assert exe.exists() and not b("irisWait")["exit"]
    with pytest.raises(Problem):
        b("open",id=b.info["profile"]["id"])
    child.rc=0
    assert b("irisWait")["exit"] and not exe.exists()
    assert b("open",id=b.info["profile"]["id"])["session"]


def test_changed_file_blocks_launch(book,monkeypatch):
    b=book
    setup(b)
    job=download(monkeypatch,b,"public")
    job["path"].write_bytes(b"YZ"+bytes(2046))
    monkeypatch.setattr(iris,"run_installer",lambda *a:pytest.fail("unexpected launch"))
    with pytest.raises(Problem):
        b("irisApply",kind="public",token=job["token"],launch=True)
    assert b.lib.col
    assert not b("irisStop")["job"]
    assert not job["path"].exists()


def test_cancel_and_refresh(book,monkeypatch):
    b=book
    setup(b)
    ready=threading.Event()
    stopped=threading.Event()
    def fetch(kind,entry,progress):
        ready.wait(5)
        try:
            progress(1)
        finally:
            stopped.set()
    monkeypatch.setattr(iris,"get_verified",fetch)
    b("irisGet",kind="personal",blob="c"*40)
    assert not b("irisStop")["job"]
    ready.set()
    assert stopped.wait(5)
    assert b.lib.iris.job is None
    values=catalog()
    values["new"]["version"]="5.4"
    monkeypatch.setattr(iris,"catalog",lambda:values)
    b.lib.iris.refresh()
    assert b("irisStatus")["versions"]["new"]["version"]=="5.4"
    monkeypatch.setattr(iris,"catalog",catalog)
    b.lib.iris.refresh()
    assert b("irisStatus")["state"]=="offline"
    assert b("irisStatus")["versions"]["new"]["version"]=="5.4"
