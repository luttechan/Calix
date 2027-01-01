"""Single-card movement and Anki-native note conversion on disposable collections."""
import pytest
from test_memoria import book, local, Problem


def deck(b):
    return b("deckCreate", name="Deck::2026::日本語::Not Currently Studying")["id"]


def only(b, ordinal=0):
    col = b.lib.col
    return str(col.db.scalar("select id from cards where ord=?", ordinal))


def change(b, cid, model_index=None, **edits):
    args = {} if model_index is None else {"model": b.info["models"][model_index]["id"]}
    form = b("edit", id=cid, **args)
    data = {name: form[name] for name in ("id", "model", "deck", "version", "tags")}
    data["fields"] = [f["value"] for f in form["fields"]]
    if form["conversion"]:
        data.update(form["conversion"])
    data.update(edits)
    return data


def snapshot(b):
    db = b.lib.col.db
    return (db.all("select id, mid, flds, tags from notes order by id"),
            db.all("select id, nid, did, odid, ord, type, queue, due, ivl, reps, lapses, flags from cards order by id"),
            db.all("select id, cid, ease, ivl from revlog order by id"))


def test_preserve_identity_reviews_undo_and_reload(book):
    b = book
    b.save(b='<b>뜻</b> [sound:단어.mp3]')
    cid = only(b)
    q = b("start", deck=b.deck)
    b("answer", token=q["token"], rating=3)
    b("flag", ids=[cid], flag=4)
    new = deck(b)
    before = snapshot(b)
    data = change(b, cid, 3, deck=new, tags="JLPT 새단어")
    b("save", **data)
    after = snapshot(b)
    assert before[2] and before[2] == after[2]
    assert before[1][0][:2] == after[1][0][:2] and before[1][0][3:] == after[1][0][3:]
    assert after[1][0][2] == int(new) and after[0][0][1] == int(data["model"])
    assert before[0][0][2] == after[0][0][2]
    assert "새단어" in after[0][0][3]
    b("undo")
    assert snapshot(b) == before
    b("redo")
    assert snapshot(b) == after
    b("close")
    b("open", id=b.info["profile"]["id"])
    assert snapshot(b) == after
    assert b("edit", id=cid)["deckName"].endswith("::Not Currently Studying")


def test_moving_one_card_leaves_the_reverse_in_place(book):
    b = book
    b.save(model=b.info["models"][1]["id"])
    target = deck(b)
    front, back = only(b, 0), only(b, 1)
    b("save", **change(b, back, deck=target))
    assert b("edit", id=front)["deck"] == b.deck
    assert b("edit", id=back)["deck"] == target


def test_keep_selected_reverse_when_converting(book):
    b = book
    b.save(model=b.info["models"][1]["id"])
    target = deck(b)
    cid = only(b, 1)
    before = snapshot(b)
    data = change(b, cid, 0, deck=target)
    with pytest.raises(Problem) as caught:
        b("save", **data)
    assert caught.value.code == "confirmLoss" and snapshot(b) == before
    b("save", **data, confirmLoss=True)
    assert only(b) == cid
    assert b("edit", id=cid)["cardCount"] == 1 and b("edit", id=cid)["deck"] == target
    b("undo")
    assert snapshot(b) == before


def test_move_and_switch_to_nonzero_cloze_ordinal(book):
    b = book
    b.save()
    cid = only(b)
    target = deck(b)
    data = change(b, cid, 4, deck=target, fields=["{{c3::辞書}}を引く", "사전"])
    b("save", **data)
    assert only(b, 2) == cid and b("edit", id=cid)["cardCount"] == 1
    assert b("edit", id=cid)["deck"] == target
    assert "辞書" not in b("preview", id=cid)["front"]["html"]
    b("save", **change(b, cid, 0, deck=b.deck, fields=["辞書", "사전"]))
    assert only(b) == cid and b("edit", id=cid)["deck"] == b.deck


def test_selected_cloze_survives_collapsing_to_basic(book):
    b = book
    b.save("{{c1::한국}}과 {{c2::일본}}", "국가", model=b.info["models"][4]["id"])
    cid = only(b, 1)
    dest = deck(b)
    data = change(b, cid, 0, fields=["한국과 일본","국가"], deck=dest)
    before = snapshot(b)
    with pytest.raises(Problem) as caught:
        b("save", **data)
    assert caught.value.code == "confirmLoss" and snapshot(b) == before
    b("save", **data, confirmLoss=True)
    assert only(b) == cid and b("edit", id=cid)["deck"] == dest
    assert b("edit", id=cid)["cardCount"] == 1
    b("undo")
    assert snapshot(b) == before


def test_loss_and_field_remapping(book):
    b = book
    b("save", model=b.info["models"][2]["id"], fields=["질문","답","생성"],deck=b.deck,tags="태그")
    cid = only(b)
    data = change(b, cid, 0, mapping=[1,0], fields=["답", "질문"])
    before = snapshot(b)
    with pytest.raises(Problem) as caught:
        b("save", **data)
    assert "필드" in str(caught.value) and snapshot(b) == before
    b("save", **data, confirmLoss=True)
    assert change(b, cid)["fields"] == ["답","질문"]


@pytest.mark.parametrize("bad", [{"mapping":[1,1]}, {"mapping":[1,2]}, {"mapping":[True,0]},
                                 {"mapping":[1]}, {"schema":"obsolete"}, {"deck":"0"}, {"fields":["",""]}])
def test_invalid_selection_leaves_note_untouched(book, bad):
    book.save()
    data = change(book, only(book), 3, **bad)
    before = snapshot(book)
    with pytest.raises(Problem):
        book("save", **data)
    assert snapshot(book) == before


def test_moving_underneath_an_open_form_cancels_save(book):
    book.save()
    cid = only(book)
    data = change(book, cid, 1)
    book.lib.col.set_deck([int(cid)], int(deck(book)))
    before = snapshot(book)
    with pytest.raises(Problem, match="바뀌었습니다"):
        book("save", **data)
    assert snapshot(book) == before


def test_failed_conversion_rolls_back_a_completed_deck_move(book, monkeypatch):
    book.save()
    cid = only(book)
    target = deck(book)
    data = change(book, cid, 1, deck=target)
    before = snapshot(book)
    col = book.lib.col
    def fail(*args):
        assert col.get_card(int(cid)).did == int(target)
        raise RuntimeError("simulated failure")
    monkeypatch.setattr(col.models, "change_notetype_of_notes", fail)
    with pytest.raises(RuntimeError):
        book("save", **data)
    assert snapshot(book) == before


def test_noop_does_not_create_undo_step(book):
    book.save()
    previous = book.lib.col.undo_status()
    book("save", **change(book, only(book)))
    assert book.lib.col.undo_status() == previous


def test_filtered_study_shows_original_deck_and_moves_out(book):
    b = book
    b.save()
    cid = only(b)
    target = deck(b)
    temporary = b("filterSave", name="틀린 카드", reschedule=False,
                  terms=[dict(search="tag:JLPT",limit=10,order=1)])["id"]
    form = b("edit", id=cid)
    assert form["filtered"] and form["deck"] == b.deck
    with pytest.raises(Problem):
        b("save", **change(b, cid, deck=temporary))
    b("save", **change(b, cid, deck=target))
    assert not b("edit", id=cid)["filtered"]
    assert b("edit", id=cid)["deck"] == target
