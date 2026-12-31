import pytest

from learning_calendar import planner, practice
from learning_calendar.storage import Store


def record(fields, grade):
    store = Store(":memory:")
    try:
        context = planner.context(store)
        plan = dict(code="custom", title="채점", rule="sum",
                    fields=fields, stages=[dict(name="실전", minutes=30)])
        practice.dispatch(store, "practice.save", dict(
            context=context, kind="record", assessment=grade, paper=plan, stamp=practice._now()))
        return practice.dispatch(store, "practice.read", dict(context=context, kind="record"))["items"][0]
    finally:
        store.close()


def test_rc59_decimal_total_at_maximum_survives_saving():
    fields = [dict(name="영역", full=value, count=0, method="manual") for value in (0.3, 0.6)]
    assert record(fields, dict(overall=0.9))["assessment"]["overall"] == 0.9
    with pytest.raises(ValueError):
        record(fields, dict(overall=0.901))


def test_rc60_pasted_spreadsheet_answers_round_trip():
    fields = [dict(name="수학", full=6, count=3, method="points")]
    fields_in = dict(key="1\t2\t3", answers="1\t-\t3", weights="2\t2\t2")
    result = record(fields, dict(marks=[fields_in]))["assessment"]["marks"][0]
    for k, value in fields_in.items():
        assert result[k].split() == value.split()
    with pytest.raises(ValueError):
        record(fields, dict(marks=[dict(fields_in, answers="1\0\t2\t3")]))
