"""Backward-compatible shim for the original Hyderabad-only data module.

All data now lives in the multi-city data layer: the Attraction dataclass in
backend.data.attraction, the dataset in backend.data.cities.hyderabad, and the
graph/cache plumbing in backend.data.city_context. The names re-exported here
are the SAME objects held by the Hyderabad CityContext, so in-place mutation
(e.g. of GRAPH) keeps working for existing consumers.
"""
from __future__ import annotations
from typing import Dict, List, Tuple

from backend.data.attraction import Attraction
from backend.data.city_context import build_graph, get_context, haversine

_CONTEXT = get_context("hyderabad")

ATTRACTIONS: List[Attraction] = _CONTEXT.attractions
ATTRACTION_MAP: Dict[int, Attraction] = _CONTEXT.attraction_map
GRAPH: Dict[int, List[Tuple[int, float, float, float]]] = _CONTEXT.graph


def straight_line_distance(a_id: int, b_id: int) -> float:
    return _CONTEXT.straight_line_distance(a_id, b_id)


def get_neighbors(node_id: int) -> List[Tuple[int, float, float, float]]:
    return _CONTEXT.get_neighbors(node_id)


def get_attraction(a_id: int) -> Attraction:
    return _CONTEXT.get_attraction(a_id)


if __name__ == "__main__":
    from backend.data.locations import CITIES

    print("=" * 60)
    print("HYDERABAD TOURIST ATTRACTIONS — KNOWLEDGE BASE")
    print("(Hyderabad is one of the available destinations: "
          + ", ".join(info.name for info in CITIES.values()) + ")")
    print("=" * 60)
    for a in ATTRACTIONS:
        status = f"{a.opening_time:02d}:00–{a.closing_time:02d}:00"
        print(
            f"  [{a.id:2d}] {a.name:<30} | Rs{a.entry_cost:<5} | {a.duration_min} min | "
            f"{a.category:<15} | *{a.rating} | {status}"
        )

    print("\n" + "=" * 60)
    print("GRAPH CONNECTIVITY SUMMARY")
    print("=" * 60)
    total_edges = sum(len(v) for v in GRAPH.values()) // 2
    print(f"  Nodes: {len(ATTRACTIONS)} attractions")
    print(f"  Edges: {total_edges} road connections")
    for a in ATTRACTIONS:
        nbrs = GRAPH[a.id]
        nbr_names = [ATTRACTION_MAP[n[0]].name for n in nbrs[:3]]
        print(
            f"  {a.name:<30} -> {len(nbrs)} neighbors  (e.g. {', '.join(nbr_names)}...)"
        )

    print("\n" + "=" * 60)
    print("SAMPLE DISTANCES")
    print("=" * 60)
    pairs = [(0, 1), (0, 16), (1, 10), (2, 7), (5, 0)]
    for a_id, b_id in pairs:
        d = straight_line_distance(a_id, b_id)
        a, b = ATTRACTION_MAP[a_id], ATTRACTION_MAP[b_id]
        print(f"  {a.name:<25} <-> {b.name:<25} : {d:.2f} km (straight-line)")
