from itertools import product
from json import dumps

import pytest

from learning_calendar import assistant_home as home
from learning_calendar.storage import Store


@pytest.fixture
def orchard(tmp_path):
    store = Store(tmp_path / "studio.sqlite")
    home.ensure_home(store)
    yield store
    store.close()


def test_suggestion_and_apply_keep_the_original_room_until_confirmed(orchard):
    original = home.read_home(orchard)
    owned = list(home.BY_ID)[:72]
    original["owned"] = owned
    original["rooms"] = {"clone": {"wallpaper": "berry-milk", "lighting": "night",
                                   "layout": {"desk": [2, -1]}}, "gana": {"lighting": "dusk"}}
    orchard.set_meta(home.KEY, dumps(original))
    result = home.visit(orchard, "clone", 10, 0, "suggest")
    assert home.read_home(orchard)["rooms"] == original["rooms"]
    suggestion = result["suggestion"]
    pieces = [[key for key in owned if home.BY_ID[key]["slot"] == slot] for slot in home.DECOR_SLOTS]
    assert all(pieces)
    assert suggestion["percent"] == max(
        home.room_growth({"owned": owned, "rooms": {"clone": dict(zip(home.DECOR_SLOTS, ids))}})["rooms"]["clone"]["percent"]
        for ids in product(*pieces)
    )
    applied = home.visit(orchard, "clone", 10, 0, "arrange", suggestion["items"])
    assert applied["roomGrowth"]["rooms"]["clone"]["percent"] == suggestion["percent"]
    assert applied["owned"] == owned
    assert applied["layout"] == {"desk": [2, -1]}
    assert home.visit(orchard, "clone", 10, 0, "suggest")["suggestion"] == suggestion
    home.visit(orchard, "clone", 10, 0, "arrange", {})
    assert home.read_home(orchard)["rooms"] == original["rooms"]


def test_empty_suggestion_and_invalid_sets(orchard):
    assert home.visit(orchard, "clone", 1, 0, "suggest")["suggestion"] == {"items": {}, "percent": 0}
    record = home.read_home(orchard)
    record["owned"] = ["ribbon-lamp"]
    orchard.set_meta(home.KEY, dumps(record))
    for invalid in (None, [], {"desk": "ribbon-lamp", "wall": "postcard"}, {"rug": "ribbon-lamp"},
                    {"fruit": "ribbon-lamp"}, {"desk": []}):
        with pytest.raises(ValueError):
            home.visit(orchard, "clone", 1, 0, "arrange", invalid)
        assert home.read_home(orchard)["rooms"] == {}


def test_gate_counts_reflect_the_same_interaction(orchard, monkeypatch):
    monkeypatch.setattr(home, "world_end_available", lambda *args: True)
    state = home.read_home(orchard)
    state.update(boxes=1, owned=["ribbon-lamp"])
    orchard.set_meta(home.KEY, dumps(state))

    def counts(result):
        return {goal["key"]: goal["value"] for leg in result["space"]["finalRoute"]["legs"]
                for goal in leg["goals"]}

    drops = home.visit(orchard, "clone", 30, 0, "open")
    assert counts(drops)["collection"] == len(drops["owned"]) == 2
    equipped = home.visit(orchard, "clone", 30, 0, "equip", "ribbon-lamp")
    assert counts(equipped)["decor"] == 1
    assert counts(home.visit(orchard, "clone", 30, 0, "arrange", {}))["decor"] == 0
