"""Multi-city (YatraAI) coverage: registry, contexts, graphs, and API.

The backend auto-discovers 7 city datasets under backend.data.cities:
hyderabad (25 attractions, ids 0-24), delhi (12, 100-111), jaipur (12,
200-211), mumbai (11, 300-310), bengaluru (10, 400-409), goa (11, 500-510),
agra (8, 600-607). These tests pin down that contract plus the city-aware
API behavior, including Hyderabad as the backward-compatible default.
"""
from collections import deque

import pytest
from fastapi.testclient import TestClient

from backend.data.city_context import get_context
from backend.data.locations import CITIES, list_states, resolve_city
from backend.main import app

client = TestClient(app)

EXPECTED_CITIES = {
    "hyderabad": {"count": 25, "min_id": 0, "max_id": 24, "state": "Telangana"},
    "delhi": {"count": 12, "min_id": 100, "max_id": 111, "state": "Delhi"},
    "jaipur": {"count": 12, "min_id": 200, "max_id": 211, "state": "Rajasthan"},
    "mumbai": {"count": 11, "min_id": 300, "max_id": 310, "state": "Maharashtra"},
    "bengaluru": {"count": 10, "min_id": 400, "max_id": 409, "state": "Karnataka"},
    "goa": {"count": 11, "min_id": 500, "max_id": 510, "state": "Goa"},
    "agra": {"count": 8, "min_id": 600, "max_id": 607, "state": "Uttar Pradesh"},
}

EXPECTED_STATES = [
    "Delhi",
    "Goa",
    "Karnataka",
    "Maharashtra",
    "Rajasthan",
    "Telangana",
    "Uttar Pradesh",
]

CITY_KEYS = sorted(EXPECTED_CITIES)


# ---------------------------------------------------------------------------
# 1. Registry
# ---------------------------------------------------------------------------


def test_registry_has_exactly_seven_cities():
    assert set(CITIES.keys()) == set(EXPECTED_CITIES)
    assert len(CITIES) == 7


def test_list_states_returns_seven_sorted_states():
    states = list_states()
    assert states == EXPECTED_STATES
    assert states == sorted(states)


@pytest.mark.parametrize("key", CITY_KEYS)
def test_resolve_city_accepts_name_case_insensitively(key):
    display_name = CITIES[key].name
    assert resolve_city(display_name) == key
    assert resolve_city(display_name.upper()) == key
    assert resolve_city(key.upper()) == key


@pytest.mark.parametrize(
    "alias,expected",
    [
        ("HYD", "hyderabad"),
        ("bangalore", "bengaluru"),
        ("bombay", "mumbai"),
        ("new delhi", "delhi"),
        ("pink city", "jaipur"),
    ],
)
def test_resolve_city_aliases(alias, expected):
    assert resolve_city(alias) == expected


def test_resolve_city_unknown_returns_none():
    assert resolve_city("atlantis") is None


# ---------------------------------------------------------------------------
# 2. Contexts
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("key", CITY_KEYS)
def test_context_builds_with_expected_dataset(key):
    expected = EXPECTED_CITIES[key]
    ctx = get_context(key)
    assert ctx.info.key == key
    assert len(ctx.attractions) == expected["count"]
    ids = {a.id for a in ctx.attractions}
    assert len(ids) == expected["count"]  # unique within the city
    assert min(ids) == expected["min_id"]
    assert max(ids) == expected["max_id"]
    assert set(ctx.attraction_map.keys()) == ids


def test_attraction_ids_unique_across_all_cities():
    all_ids = [
        a.id for key in CITY_KEYS for a in get_context(key).attractions
    ]
    assert len(all_ids) == len(set(all_ids))


@pytest.mark.parametrize("key", CITY_KEYS)
def test_attraction_city_and_state_backfilled(key):
    info = CITIES[key]
    for a in get_context(key).attractions:
        assert a.city == info.name
        assert a.state == info.state


@pytest.mark.parametrize("key", CITY_KEYS)
def test_attraction_field_invariants(key):
    for a in get_context(key).attractions:
        assert a.opening_time < a.closing_time, a
        assert 0 <= a.rating <= 5, a
        assert a.duration_min > 0, a
        assert a.entry_cost >= 0, a
        for period in ("morning", "afternoon", "evening"):
            assert period in a.crowd_probs, (a, period)


# ---------------------------------------------------------------------------
# 3. Graphs
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("key", CITY_KEYS)
def test_graph_every_node_has_a_neighbor(key):
    graph = get_context(key).graph
    assert set(graph.keys()) == set(get_context(key).attraction_map.keys())
    for node_id, neighbors in graph.items():
        assert len(neighbors) >= 1, f"{key} node {node_id} is isolated"


@pytest.mark.parametrize("key", CITY_KEYS)
def test_graph_is_connected(key):
    graph = get_context(key).graph
    start = next(iter(graph))
    seen = {start}
    queue = deque([start])
    while queue:
        node = queue.popleft()
        for edge in graph[node]:
            nxt = edge[0]
            if nxt not in seen:
                seen.add(nxt)
                queue.append(nxt)
    assert seen == set(graph.keys())


# ---------------------------------------------------------------------------
# 4. API
# ---------------------------------------------------------------------------


def test_get_cities_returns_seven_with_counts():
    res = client.get("/api/cities")
    assert res.status_code == 200
    data = res.json()
    assert len(data) == 7
    by_key = {c["key"]: c for c in data}
    assert set(by_key) == set(EXPECTED_CITIES)
    for key, expected in EXPECTED_CITIES.items():
        assert by_key[key]["attraction_count"] == expected["count"]
        assert by_key[key]["state"] == expected["state"]


def test_get_states_returns_seven_states():
    res = client.get("/api/states")
    assert res.status_code == 200
    assert res.json()["states"] == EXPECTED_STATES


@pytest.mark.parametrize("key", CITY_KEYS)
def test_get_attractions_filtered_by_city(key):
    res = client.get("/api/attractions", params={"city": key})
    assert res.status_code == 200
    assert len(res.json()) == EXPECTED_CITIES[key]["count"]


def test_get_attractions_unknown_city_404():
    res = client.get("/api/attractions", params={"city": "atlantis"})
    assert res.status_code == 404


@pytest.mark.parametrize("key", CITY_KEYS)
def test_get_city_attractions_route(key):
    res = client.get(f"/api/cities/{key}/attractions")
    assert res.status_code == 200
    data = res.json()
    assert len(data) == EXPECTED_CITIES[key]["count"]
    for a in data:
        assert EXPECTED_CITIES[key]["min_id"] <= a["id"] <= EXPECTED_CITIES[key]["max_id"]


def test_get_city_attractions_unknown_city_404():
    res = client.get("/api/cities/atlantis/attractions")
    assert res.status_code == 404


def test_search_run_jaipur():
    res = client.post(
        "/api/search/run",
        json={"start_id": 200, "goal_ids": [201, 203], "city": "jaipur"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["success"] is True
    assert data["path"][0] == 200
    assert set(data["path"]) >= {200, 201, 203}


def test_csp_schedule_jaipur():
    res = client.post(
        "/api/csp/schedule",
        json={"attraction_ids": [200, 201, 203], "city": "jaipur"},
    )
    assert res.status_code == 200
    assert res.json()["success"] is True


def test_hybrid_plan_delhi():
    res = client.post(
        "/api/hybrid/plan",
        json={"start_id": 100, "goal_ids": [101, 102], "city": "delhi"},
    )
    assert res.status_code == 200
    assert res.json()["success"] is True


@pytest.mark.parametrize(
    "url,payload",
    [
        ("/api/search/run", {"start_id": 200, "goal_ids": [201]}),
        ("/api/csp/schedule", {"attraction_ids": [200, 201]}),
        ("/api/hybrid/plan", {"start_id": 200, "goal_ids": [201]}),
    ],
)
def test_unknown_city_rejected_422(url, payload):
    res = client.post(url, json={**payload, "city": "atlantis"})
    assert res.status_code == 422


@pytest.mark.parametrize(
    "url,payload",
    [
        ("/api/search/run", {"start_id": 0, "goal_ids": [201]}),
        ("/api/search/run", {"start_id": 200, "goal_ids": [0]}),
        ("/api/csp/schedule", {"attraction_ids": [0, 201]}),
        ("/api/hybrid/plan", {"start_id": 0, "goal_ids": [201]}),
    ],
)
def test_cross_city_ids_rejected_422(url, payload):
    """Hyderabad ids (0-24) are invalid when city='jaipur'."""
    res = client.post(url, json={**payload, "city": "jaipur"})
    assert res.status_code == 422


# ---------------------------------------------------------------------------
# 5. Backward compatibility (Hyderabad default)
# ---------------------------------------------------------------------------


def test_search_run_without_city_defaults_to_hyderabad():
    res = client.post("/api/search/run", json={"start_id": 0, "goal_ids": [1]})
    assert res.status_code == 200
    data = res.json()
    assert data["success"] is True
    assert data["path"][0] == 0
    assert data["city"] == "Hyderabad"
