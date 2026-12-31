"""Pre-release regressions. All decks are created inside pytest's tmp_path."""
import pytest
from test_memoria import book, local, Problem
from mediafiles import plain, type_answer
import rehearsal


def cloze(book, question):
    model = next(m["id"] for m in book.info["models"] if m["name"] == "Cloze")
    book.save(question, "예시", model=model)
    return book.lib.col.get_card(book.lib.col.find_cards("")[0])


def test_rc26_nested_cloze_typing_uses_anki_answers(book):
    question = "{{c1::서울 {{c2::특별시}}::지역}}"
    cloze(book, question)
    answers = {}
    for cid in book.lib.col.find_cards(""):
        card = book.lib.col.get_card(cid)
        answers[card.ord] = type_answer(card, "cloze:" + card.note().keys()[0])
    assert answers == {0: "서울 특별시", 1: "특별시"}


def test_rc27_reject_lost_cloze_before_individual_or_bulk_save(book):
    card = cloze(book, "도시 {{c1::서울}}")
    original = book("edit", id=str(card.id))
    with pytest.raises(Problem):
        book("save", id=str(card.id), version=original["version"], fields=["도시 서울", "예시"])
    with pytest.raises(Problem):
        book("plan", action="replaceField", ids=[str(card.id)], field=original["fields"][0]["name"],
             source="{{c1::서울}}", target="서울")
    assert book("edit", id=str(card.id))["fields"] == original["fields"]


def test_rc28_rich_line_breaks_do_not_join_words_in_browse_and_typing(book):
    for markup in ["red<br />blue", "red<BR>blue", "<div>red</div><div>blue</div>",
                   "<p>red</p><p>blue</p>","<table><tr><td>red</td><td>blue</td></tr></table>"]:
        assert plain(markup) == "red blue", markup
    assert plain("<b>수</b>요일") == "수요일"


def test_rc29_literal_entities_are_decoded_exactly_once(book):
    book.save("HTML", "Print &amp;lt; and &amp;amp;")
    assert book("search")["items"][0]["second"] == "Print &lt; and &amp;"


def test_rc30_reverse_blank_back_falls_back_to_standard_side(book):
    book.save("front", "<div><br></div>")
    row = book("examStart", count=1, group="all", reverse=True)
    assert row.get("standardSide") is True
    assert "front" in row["front"]["html"]


def test_rc31_exam_shuffle_cannot_reorder_paged_search(book, monkeypatch):
    for word in ["a", "b", "c"]:
        book.save(word)
    before = book("search")["items"]
    monkeypatch.setattr(rehearsal.random,"shuffle",lambda rows: rows.reverse())
    book("examStart", selection=dict(allMatches=True,search={},count=3), includeHidden=True, shuffle=True)
    book("examEnd")
    assert book("search")["items"] == before


def test_rc32_duplicates_after_last_page_removed(book):
    book.save("a")
    book.save("a",allowDuplicate=True)
    field = book("edit",id=book("search")["items"][0]["id"])["fields"][0]["name"]
    rows = book("duplicates", field=field, offset=40)
    assert (rows["offset"],rows["total"],len(rows["items"])) == (0,1,1)


def test_rc33_move_preview_only_counts_cards_that_change_decks(book):
    book.save("a")
    book.save("b")
    ids = [r["id"] for r in book("search")["items"]]
    target = book("deckCreate",name="다른 덱")["id"]
    book("apply",token=book("plan", action="move", deck=target, ids=ids[:1])["token"])
    move = book("plan", action="move", deck=target, ids=ids)
    assert (move["selected"], move["count"]) == (2,1)
    book("apply",token=move["token"])
    assert book("search", deck=target)["total"] == 2
    assert book("plan", action="move", deck=target, ids=ids)["count"] == 0
