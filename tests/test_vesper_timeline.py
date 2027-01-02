"""Vesper focus ranges travel in the same transaction as actual study time."""
import pytest
from test_calix_cloud import UID, devices, login
from learning_calendar import planner, vesper_cloud, focus_timeline


def submit(api, ident, row, rev, base=None):
    response = dict(offer=dict(changes={"focus":{ident: {"value":row,"base":base}}}))
    return vesper_cloud.accept(api,response,rev,UID)


def snapshot(api,ident):
    return vesper_cloud.capture(api,{},[])["snapshot"]["records"]["focus"][ident]


def test_segments_with_pause_and_retry(devices):
    a,_,_ = devices
    login(a)
    key = "m:"+"c"*32
    row = dict(day=planner.today_key(),seconds=65,activity="서양사",review=True,intervals="0-30,60-95")
    for rev in (3,3,4):
        assert submit(a,key,row,rev) == []
    stored=snapshot(a,key)
    assert stored["value"]==row
    assert [item["start"] for item in focus_timeline.for_day(a.store.db,row["day"])]==[0,60]
    old_client={k:v for k,v in row.items() if k!="intervals"}
    assert submit(a,key,dict(old_client,activity="복습"),5,stored["revision"]) == []
    assert snapshot(a,key)["value"]["intervals"] == row["intervals"]
    assert submit(a,key,dict(old_client,seconds=20),6,snapshot(a,key)["revision"])==[]
    assert "intervals" not in snapshot(a,key)["value"]


@pytest.mark.parametrize("bad", ["0-50,45-50", "0-101", "2-2", "1-0", "86399-86401", " ", None, False, [], "1-4,"])
def test_invalid_segment_rolls_back_the_entire_edit(devices,bad):
    a,_,_ = devices
    login(a)
    key = "m:"+"f"*32
    row = dict(day=planner.today_key(),seconds=100,intervals="10-110")
    assert submit(a,key,row,1)==[]
    previous=snapshot(a,key)
    assert submit(a,key,dict(row,seconds=20,intervals=bad),2,previous["revision"])==["focus/"+key]
    assert snapshot(a,key)==previous
