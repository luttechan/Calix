import pytest
from test_memoria import book, local, Problem


def test_shared_options(book):
    b = book
    b.save("café")
    p = b("preferences")
    updates = dict(rollover=3, ignore_accents_in_search=True, show_intervals_on_buttons=False,
                   show_remaining_due_counts=False, hide_audio_play_buttons=True, time_limit_secs=300)
    saved = b("setPreferences", before=p, changes=updates)
    assert saved == p | updates
    assert b("search", q="cafe", field="Front")["total"] == 1
    assert b.lib.col.get_preferences().scheduling.rollover == 3
    for before, change in [(p, {"rollover":5}), (saved, {"rollover":24}),
                           (saved, {"ignore_accents_in_search":1}), (saved, {"sideload":True})]:
        with pytest.raises(Problem):
            b("setPreferences",before=before,changes=change)
    q=b("start",deck=b.deck)
    o=q["options"]
    assert o["hideAudio"] and not o["counts"] and not o["intervals"] and o["sessionTime"]==300
    b("close")
    opened=b("open",id=b.info["profile"]["id"])
    assert opened["prefs"]==saved


def test_extend_one_day_and_history(book):
    b=book
    b.save()
    b.save("辞書2")
    deck=b.lib.col.decks.get(b.deck)
    deck["newLimit"]=0
    b.lib.col.decks.update(deck)
    assert b("start",deck=b.deck)["done"]
    with pytest.raises(Problem):
        b("extendDay",deck=b.deck,new=0,review=0)
    b("extendDay",deck=b.deck,new=1,review=0)
    q=b("start",deck=b.deck)
    assert q["counts"][0]==1
    cid=q["card"]["id"]
    assert not b("cardHistory",id=cid)["logs"]
    b("answer",rating=3,token=q["token"])
    r=b("cardHistory",id=cid)
    assert r["deck"]=="언어::제1과" and r["count"]==1 and r["reviews"]==1
    assert r["logs"][0]["rating"]==3 and r["logs"][0]["interval"]>0
    assert not b("cardHistory",id=cid,offset=1)["logs"]
    assert b.lib.col.decks.get(b.deck)["newLimit"]==0


def test_bury_current_and_reject_repeat(book):
    b=book
    b.save()
    q=b("start",deck=b.deck)
    out=b("reviewBury",token=q["token"])
    assert out["done"] and out["counts"]["hidden"]
    assert b.lib.col.get_card(int(q["card"]["id"])).queue<0
    with pytest.raises(Problem):
        b("reviewBury",token=q["token"])
    b("undo")
    assert b("start",deck=b.deck)["card"]["id"]==q["card"]["id"]


def test_typed_answer_and_safe_markup(book):
    b=book
    assert b("compareAnswer",expected="café",actual="cafe",combining=False)==[[["typeGood","café"]]]
    assert b("compareAnswer",expected="Orange",actual="orange",ignoreCase=True)==[[["typeGood","Orange"]]]
    wrong=b("compareAnswer",expected="café",actual="cafè")
    assert wrong[0][-1][0]=="typeBad" and wrong[1][-1][0]=="typeMissed"
    rows=b("compareAnswer",expected="safe",actual="<script>unsafe</script>")
    assert all(k in {"typeGood","typeBad","typeMissed"} for r in rows for k,_ in r)
    with pytest.raises(Problem):
        b("compareAnswer",expected="word",actual="a"*16385)
