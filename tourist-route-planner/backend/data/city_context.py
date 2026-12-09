from __future__ import annotations
import math
from typing import Dict, List, Tuple

from backend.data.attraction import Attraction
from backend.data.locations import CITIES, CityInfo, attractions_for, resolve_city


def haversine(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    R = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lng2 - lng1)
    a = (
        math.sin(dphi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2) ** 2
    )
    a = max(0.0, min(1.0, a))
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def build_graph(
    attractions: List[Attraction],
    max_road_km: float = 15.0,
    road_factor: float = 1.35,
    avg_speed_kmh: float = 20.0,
    auto_cost_per_km: float = 12.0,
) -> Dict[int, List[Tuple[int, float, float, float]]]:
    if avg_speed_kmh <= 0:
        raise ValueError(
            "avg_speed_kmh must be strictly positive to avoid division by zero"
        )

    graph: Dict[int, List[Tuple[int, float, float, float]]] = {
        a.id: [] for a in attractions
    }

    edges_added = set()

    for src in attractions:
        distances = []
        for dst in attractions:
            if src.id == dst.id:
                continue
            sl_dist = haversine(src.lat, src.lng, dst.lat, dst.lng)
            distances.append((sl_dist, dst))

        distances.sort(key=lambda x: x[0])

        for idx, (sl_dist, dst) in enumerate(distances):
            if sl_dist <= max_road_km or idx < 3:
                edge_key = tuple(sorted((src.id, dst.id)))
                if edge_key not in edges_added:
                    edges_added.add(edge_key)
                    road_km = round(sl_dist * road_factor, 2)
                    time_min = round((road_km / avg_speed_kmh) * 60, 1)
                    cost_inr = round(road_km * auto_cost_per_km, 0)
                    graph[src.id].append((dst.id, road_km, time_min, cost_inr))
                    graph[dst.id].append((src.id, road_km, time_min, cost_inr))

    return graph


class CityContext:
    """Per-city dataset: shared attraction list, lookup map, road graph,
    and a precomputed straight-line distance cache."""

    def __init__(self, info: CityInfo, attractions: List[Attraction]):
        self.info = info
        self.attractions = attractions  # same list object (mutable, shared)
        self.attraction_map: Dict[int, Attraction] = {
            a.id: a for a in attractions
        }
        self.graph: Dict[int, List[Tuple[int, float, float, float]]] = (
            build_graph(attractions)
        )
        for a in self.attractions:
            if not a.city:
                a.city = info.name
            if not a.state:
                a.state = info.state
        # Precomputed pairwise straight-line distance cache to avoid
        # haversine trig overhead during search.
        self._distance_cache: Dict[Tuple[int, int], float] = {}
        for a in self.attractions:
            for b in self.attractions:
                self._distance_cache[(a.id, b.id)] = haversine(
                    a.lat, a.lng, b.lat, b.lng
                )

    def get_neighbors(self, node_id: int) -> List[Tuple[int, float, float, float]]:
        return self.graph.get(node_id, [])

    def straight_line_distance(self, a_id: int, b_id: int) -> float:
        return self._distance_cache.get((a_id, b_id), 0.0)

    def get_attraction(self, a_id: int) -> Attraction:
        return self.attraction_map[a_id]


_CONTEXTS: Dict[str, CityContext] = {}


def get_context(city: str = "hyderabad") -> CityContext:
    """Return the cached CityContext for a city key, name, or alias."""
    key = resolve_city(city)
    if key is None:
        raise KeyError(
            f"Unknown city {city!r}. Available: {', '.join(all_city_keys())}"
        )
    if key not in _CONTEXTS:
        _CONTEXTS[key] = CityContext(CITIES[key], attractions_for(key))
    return _CONTEXTS[key]


def all_city_keys() -> List[str]:
    """Sorted keys of all discovered cities."""
    return sorted(CITIES.keys())
