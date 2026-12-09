from fastapi.testclient import TestClient

from backend.data.city_context import get_context
from backend.main import app

client = TestClient(app, raise_server_exceptions=False)

SLOT_KEYS = {"morning", "afternoon", "evening"}


def _post(payload: dict):
    return client.post("/api/trip/plan", json=payload)


def test_trip_plan_happy_path():
    response = _post({"cities": ["hyderabad", "jaipur"], "days_per_city": 1})
    assert response.status_code == 200
    data = response.json()

    assert data["success"] is True
    assert data["cities"] == ["hyderabad", "jaipur"]
    assert data["city_names"] == ["Hyderabad", "Jaipur"]
    assert data["failure_reason"] is None

    assert len(data["days"]) == 2
    assert [d["day"] for d in data["days"]] == [1, 2]
    for entry in data["days"]:
        assert entry["note"] is None
        assert entry["schedule"] is not None
        assert set(entry["schedule"].keys()) == SLOT_KEYS
        for slot_entries in entry["schedule"].values():
            for item in slot_entries:
                assert "attraction_id" in item
                assert "name" in item

    assert len(data["legs"]) == 1
    leg = data["legs"][0]
    assert leg["from_city"] == "hyderabad"
    assert leg["to_city"] == "jaipur"
    # Hyderabad–Jaipur is ~1095 km straight-line, so the heuristic flies.
    assert leg["mode"] == "flight"
    assert 1000 <= leg["distance_km"] <= 1200
    assert leg["duration_min"] > 0
    assert leg["est_cost_inr"] > 0

    assert data["total_est_cost_inr"] > 0
    assert data["total_distance_km"] > 0
    assert "estimate" in data["explanation"].lower()


def test_trip_plan_start_city_reorders():
    response = _post({"cities": ["jaipur", "hyderabad"], "start_city": "hyderabad"})
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True
    assert data["cities"][0] == "hyderabad"
    assert data["cities"] == ["hyderabad", "jaipur"]
    assert data["days"][0]["city"] == "hyderabad"
    assert data["legs"][0]["from_city"] == "hyderabad"


def test_trip_plan_multi_day():
    response = _post({"cities": ["hyderabad", "jaipur"], "days_per_city": 2})
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True

    assert len(data["days"]) == 4
    assert [d["day"] for d in data["days"]] == [1, 2, 3, 4]
    assert [d["city"] for d in data["days"]] == [
        "hyderabad",
        "hyderabad",
        "jaipur",
        "jaipur",
    ]
    for entry in data["days"]:
        assert entry["schedule"] is not None
        assert set(entry["schedule"].keys()) == SLOT_KEYS


def test_trip_plan_interests_filter():
    response = _post(
        {"cities": ["hyderabad", "jaipur"], "interests": ["historical"]}
    )
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True

    attraction_map = get_context("jaipur").attraction_map
    jaipur_ids = [
        item["attraction_id"]
        for entry in data["days"]
        if entry["city"] == "jaipur"
        for slot_entries in entry["schedule"].values()
        for item in slot_entries
    ]
    assert jaipur_ids, "expected jaipur to schedule some attractions"
    for aid in jaipur_ids:
        assert attraction_map[aid].category == "historical"


def test_trip_plan_long_leg_is_flight():
    response = _post({"cities": ["hyderabad", "delhi"]})
    assert response.status_code == 200
    leg = response.json()["legs"][0]
    assert leg["mode"] == "flight"
    assert leg["distance_km"] > 800


def test_trip_plan_short_leg_is_road():
    response = _post({"cities": ["delhi", "jaipur"]})
    assert response.status_code == 200
    leg = response.json()["legs"][0]
    # Delhi–Jaipur is ~235 km straight-line.
    assert leg["mode"] == "road"
    assert leg["distance_km"] < 300


def test_trip_plan_mid_leg_is_train():
    response = _post({"cities": ["hyderabad", "bengaluru"]})
    assert response.status_code == 200
    leg = response.json()["legs"][0]
    # Hyderabad–Bengaluru is ~500 km straight-line.
    assert leg["mode"] == "train"
    assert 300 <= leg["distance_km"] <= 800


def test_trip_plan_unknown_city_422():
    response = _post({"cities": ["hyderabad", "atlantis"]})
    assert response.status_code == 422
    assert "Unknown city 'atlantis'" in response.text
    assert "Available cities" in response.text


def test_trip_plan_start_city_not_in_cities_422():
    response = _post({"cities": ["hyderabad", "jaipur"], "start_city": "goa"})
    assert response.status_code == 422
    assert "must be one of the trip cities" in response.text


def test_trip_plan_single_city_422():
    response = _post({"cities": ["hyderabad"]})
    assert response.status_code == 422


def test_trip_plan_partial_failure_keeps_going():
    # Hyderabad's free/cheap picks fit Rs100; Goa's top picks don't, so Goa
    # is recorded with a note while the trip still succeeds.
    response = _post({"cities": ["hyderabad", "goa"], "budget_inr": 100})
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True

    by_city = {entry["city"]: entry for entry in data["days"]}
    assert by_city["hyderabad"]["schedule"] is not None
    assert by_city["hyderabad"]["note"] is None
    assert by_city["goa"]["schedule"] is None
    assert by_city["goa"]["note"]


def test_trip_plan_infeasible_everywhere():
    # A Rs100 budget covers neither Goa's nor Jaipur's top picks.
    response = _post({"cities": ["goa", "jaipur"], "budget_inr": 100})
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is False
    assert data["failure_reason"] == (
        "We couldn't build a trip with these constraints. "
        "Try more days, a higher budget, or fewer cities."
    )
    for entry in data["days"]:
        assert entry["schedule"] is None
        assert entry["note"]
