import pytest

from backend.algorithms.co3_csp import (
    SLOT_HOURS,
    TIME_SLOTS,
    TouristCSP,
    min_conflicts,
)
from backend.data.hyderabad_attractions import ATTRACTION_MAP

BASE_ENTRY_KEYS = {"name", "slot", "entry_cost", "duration_min", "category", "rating"}


def _opening_overlap_hours(aid: int, slot: str) -> float:
    attr = ATTRACTION_MAP[aid]
    start, end = SLOT_HOURS[slot]
    return min(attr.closing_time, end) - max(attr.opening_time, start)


def test_days_one_equivalence_known_input():
    kwargs = dict(
        attraction_ids=[0, 1, 4, 16],
        budget_inr=500,
        max_time_min=420,
        must_morning=[4],
    )
    # Pinned single-day schedule produced before multi-day support existed.
    expected_slots = {4: "morning", 0: "afternoon", 1: "morning", 16: "afternoon"}

    default_result = TouristCSP(**kwargs).solve()
    explicit_result = TouristCSP(days=1, **kwargs).solve()

    assert default_result["success"] is True
    assert {aid: e["slot"] for aid, e in default_result["schedule"].items()} == expected_slots

    # Explicit days=1 must be identical to the default run (except timing).
    default_result.pop("runtime_ms")
    explicit_result.pop("runtime_ms")
    assert explicit_result == default_result

    # Single-day shape: no multi-day extras anywhere.
    assert "days" not in default_result
    for entry in default_result["schedule"].values():
        assert set(entry.keys()) == BASE_ENTRY_KEYS


def test_days_two_assigns_each_attraction_once():
    ids = [0, 1, 2, 4, 16]
    csp = TouristCSP(attraction_ids=ids, budget_inr=2000, max_time_min=1200, days=2)
    result = csp.solve()

    assert result["success"] is True
    schedule = result["schedule"]
    assert set(schedule.keys()) == set(ids)

    for entry in schedule.values():
        assert BASE_ENTRY_KEYS <= set(entry.keys())
        assert entry["day"] in (1, 2)
        assert entry["slot"] in TIME_SLOTS

    days = result["days"]
    assert set(days.keys()) == {"day_1", "day_2"}
    flattened = []
    for day_key in ("day_1", "day_2"):
        assert set(days[day_key].keys()) == set(TIME_SLOTS)
        for slot_entries in days[day_key].values():
            flattened.extend(slot_entries)
    assert len(flattened) == len(ids)
    assert {e["attraction_id"] for e in flattened} == set(ids)

    # Breakdown buckets agree with the flat schedule entries.
    for aid, entry in schedule.items():
        bucket = days[f"day_{entry['day']}"][entry["slot"]]
        assert any(e["attraction_id"] == aid for e in bucket)


def test_days_two_per_day_limits_and_opening_hours():
    ids = [0, 1, 2, 4, 16]
    csp = TouristCSP(attraction_ids=ids, budget_inr=2000, max_time_min=1200, days=2)
    result = csp.solve()
    assert result["success"] is True

    for day_key, slots in result["days"].items():
        assert day_key in ("day_1", "day_2")
        for slot, entries in slots.items():
            assert len(entries) <= 2, f"{day_key} {slot} over capacity"

    for aid, entry in result["schedule"].items():
        assert _opening_overlap_hours(aid, entry["slot"]) >= 0.5

    # The full assignment must satisfy every constraint end to end.
    assignment = {
        aid: (entry["day"] - 1, entry["slot"])
        for aid, entry in result["schedule"].items()
    }
    assert csp.all_constraints_satisfied(assignment) is True


def test_multiday_relaxes_single_day_capacity():
    # Three must-morning attractions cannot share one morning slot, but fit
    # across two mornings (capacity 2 per day).
    kwargs = dict(
        attraction_ids=[0, 1, 9],
        budget_inr=5000,
        max_time_min=800,
        must_morning=[0, 1, 9],
    )
    one_day = TouristCSP(**kwargs).solve()
    assert one_day["success"] is False
    assert one_day["failure_reason"]

    two_days = TouristCSP(days=2, **kwargs).solve()
    assert two_days["success"] is True
    for entry in two_days["schedule"].values():
        assert entry["slot"] == "morning"
    for slots in two_days["days"].values():
        assert len(slots["morning"]) <= 2


def test_impossible_constraints_failure_reason():
    # 360 + 240 + 180 = 780 min cannot fit a 120 min limit, on any day count.
    csp = TouristCSP(attraction_ids=[5, 6, 22], budget_inr=10000, max_time_min=120)
    result = csp.solve()
    assert result["success"] is False
    assert result["failure_reason"]
    assert "Time exceeded" in result["failure_reason"]

    csp_multi = TouristCSP(
        attraction_ids=[5, 6, 22], budget_inr=10000, max_time_min=120, days=3
    )
    result_multi = csp_multi.solve()
    assert result_multi["success"] is False
    assert result_multi["failure_reason"]


def test_min_conflicts_days_two():
    ids = [0, 1, 2, 4, 16]
    result = min_conflicts(ids, budget_inr=2000, max_time_min=1200, days=2)

    assert result["success"] is True
    assert result["final_conflicts"] == 0
    assert set(result["schedule"].keys()) == set(ids)
    for entry in result["schedule"].values():
        assert BASE_ENTRY_KEYS <= set(entry.keys())
        assert entry["day"] in (1, 2)
        assert entry["slot"] in TIME_SLOTS
    assert set(result["days"].keys()) == {"day_1", "day_2"}


def test_budget_is_global_across_days():
    # Rs1200 + Rs600 = Rs1800 exceeds Rs1500 no matter how many days are used.
    csp = TouristCSP(attraction_ids=[5, 12], budget_inr=1500, max_time_min=600, days=3)
    result = csp.solve()
    assert result["success"] is False
    assert "Budget exceeded" in result["failure_reason"]

    mc = min_conflicts([5, 12], budget_inr=1500, max_time_min=600, days=3)
    assert mc["success"] is False
    assert "Budget exceeded" in mc["failure_reason"]

    # Same attractions fit once the global budget covers the total cost.
    csp_ok = TouristCSP(attraction_ids=[5, 12], budget_inr=2000, max_time_min=600, days=3)
    assert csp_ok.solve()["success"] is True


def test_days_validation():
    for bad in (0, 8):
        with pytest.raises(ValueError):
            TouristCSP(attraction_ids=[0], days=bad)
        with pytest.raises(ValueError):
            min_conflicts([0], days=bad)
