import io
import json
from zipfile import ZipFile

import pytest

from learning_calendar import anki, anki_setup


def fake_anki(monkeypatch, groups=None, broken=False):
    calls = []
    identifiers = {"기본": 1, '한국어 "읽기"': 2, '한국어 "읽기"::일기': 3, '한국어 "읽기"::일기::세부': 4, '수학': 5}
    samples = [[11, 12, 13], [14, 15], [16, 17, 18, 19]]
    groups = groups if groups is not None else [dict(result=row, error=None) for row in samples]

    def run(method, params=None):
        calls.append((method, params))
        if method == "deckNamesAndIds":
            return identifiers
        if method == "getDeckStats":
            return {str(i): {"new_count": 2, "learn_count": 1, "review_count": 1} for i in range(2, 6)}
        if method == "multi":
            return groups
        if method == "getDecks":
            assert 0 < len(params["cards"]) <= 1000
            if broken:
                return {"기본": []}
            results = {}
            for card in params["cards"]:
                name = list(identifiers)[{11: 1, 12: 2, 13: 3, 14: 3, 18: 0}.get(card, 4)]
                results.setdefault(name, []).append(card)
            return results
        raise AssertionError(method)
    monkeypatch.setattr(anki, "_request", run)
    return calls


def test_exact_anki_day_ranges_and_no_double_counting(monkeypatch):
    calls = fake_anki(monkeypatch)
    result = anki.read_review(forecast=True)
    assert [call[0] for call in calls] == ["deckNamesAndIds", "getDeckStats", "multi", "getDecks"]
    actions = calls[2][1]["actions"]
    assert all(a["action"] == "findCards" for a in actions)
    assert [a["params"]["query"] for a in actions] == [
        "is:review -is:learn -is:buried -is:suspended prop:due" + value
        for value in ["<=-1", "=0", "=1"]]
    assert result["forecast"] == {"overdue": 3, "today": 2, "pending": 5, "tomorrow": 4, "ifSkipped": 9}
    by_id = {row["id"]: row["forecast"] for row in result["decks"]}
    assert by_id[2]["pending"] == 4
    assert by_id[3]["pending"] == 3
    assert by_id[4]["pending"] == 2
    assert by_id[5]["pending"] == 1
    assert by_id[1]["tomorrow"] == 1
    assert result["totals"] == dict(new=4, learning=2, review=2)


def test_large_and_empty_collections(monkeypatch):
    calls = fake_anki(monkeypatch, [[], list(range(1, 2502)), []])
    assert anki.read_review(forecast=True)["forecast"]["ifSkipped"] == 2501
    assert len([c for c in calls if c[0] == "getDecks"]) == 3
    calls = fake_anki(monkeypatch, [[], [], []])
    assert anki.read_review(forecast=True)["forecast"]["ifSkipped"] == 0
    assert all(c[0] != "getDecks" for c in calls)


@pytest.mark.parametrize("groups", [[[11], [11], []], [[False], [], []], [None, [], []], [{}, [], []], ["bad"]])
def test_partial_data_never_becomes_a_zero_forecast(monkeypatch, groups):
    fake_anki(monkeypatch, groups)
    result = anki.read_review(forecast=True)
    assert "forecast" not in result and result["forecastError"]
    assert result["totals"]["new"] == 4


def test_missing_deck_mapping_preserves_counts(monkeypatch):
    fake_anki(monkeypatch, broken=True)
    assert "forecastError" in anki.read_review(forecast=True)


def package(code="2055492159", filename="__init__.py"):
    stream = io.BytesIO()
    with ZipFile(stream, "w") as z:
        z.writestr(filename, "")
        z.writestr("manifest.json", json.dumps({"name": "Anki-Connect", "package": code}))
    return stream.getvalue()


@pytest.mark.parametrize("payload", [b"invalid", package("123"), package(filename="../__init__.py")])
def test_installer_rejects_wrong_package(payload, tmp_path, monkeypatch):
    monkeypatch.setattr(anki_setup.os, "startfile", lambda path: pytest.fail(path), raising=False)
    with pytest.raises(ValueError):
        anki_setup.handoff(payload, tmp_path)
    assert not list(tmp_path.iterdir())


def test_anki_owns_installation_and_existing_download_is_preserved(tmp_path, monkeypatch):
    existing = tmp_path / "AnkiConnect.ankiaddon"
    existing.write_bytes(b"earlier")
    calls = []
    monkeypatch.setattr(anki_setup.os, "startfile", calls.append, raising=False)
    result = anki_setup.handoff(package(), tmp_path)
    assert result == {"file": "AnkiConnect (1).ankiaddon", "opened": True}
    assert calls == [str(tmp_path / result["file"])]
    assert existing.read_bytes() == b"earlier"

    def unavailable(path):
        raise OSError
    monkeypatch.setattr(anki_setup.os, "startfile", unavailable)
    assert not anki_setup.handoff(package(), tmp_path)["opened"]
