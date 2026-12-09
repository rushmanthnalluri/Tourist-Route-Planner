from __future__ import annotations
from typing import Any, Dict, List, Optional

from backend.algorithms.co3_csp import TIME_SLOTS, TouristCSP
from backend.data.attraction import Attraction
from backend.data.city_context import CityContext, get_context, haversine
from backend.data.locations import CITIES

# Intercity leg heuristics. Distances are straight-line km between city
# centers; speeds and per-km costs are broad India travel estimates.
ROAD_MAX_KM = 300.0  # < 300 km -> road
TRAIN_MAX_KM = 800.0  # 300-800 km -> train, beyond that -> flight
ROAD_SPEED_KMH = 45.0
TRAIN_SPEED_KMH = 60.0  # effective, incl. stops
FLIGHT_SPEED_KMH = 700.0  # effective cruising speed
FLIGHT_OVERHEAD_H = 2.5  # airport overhead added to every flight leg
ROAD_COST_PER_KM = 14.0
TRAIN_COST_PER_KM = 2.5
FLIGHT_COST_PER_KM = 5.0

OVERBOOKED_NOTE = (
    "Couldn't fit these places into the available time — "
    "the day would be overbooked."
)
BUDGET_NOTE = (
    "The remaining budget couldn't cover these places — "
    "try a higher overall budget."
)
NO_MATCH_NOTE = "No attractions here match the selected interests."
TRIP_FAILURE = (
    "We couldn't build a trip with these constraints. "
    "Try more days, a higher budget, or fewer cities."
)


def _select_attractions(
    ctx: CityContext,
    interests: Optional[List[str]],
    limit: int,
    time_budget_min: float,
) -> List[Attraction]:
    """Top-rated attractions (rating desc, ties on lower entry cost) whose
    combined durations fit the city's total time budget, up to `limit`."""
    pool = ctx.attractions
    if interests:
        wanted = {i.strip().lower() for i in interests}
        pool = [a for a in pool if a.category.lower() in wanted]
    ranked = sorted(pool, key=lambda a: (-a.rating, a.entry_cost))

    selected: List[Attraction] = []
    used_min = 0.0
    for attr in ranked:
        if len(selected) >= limit:
            break
        if used_min + attr.duration_min > time_budget_min:
            continue
        selected.append(attr)
        used_min += attr.duration_min
    if not selected:
        return []

    # Open the visit at the attraction nearest the city center.
    start = min(
        selected,
        key=lambda a: haversine(
            ctx.info.center_lat, ctx.info.center_lng, a.lat, a.lng
        ),
    )
    selected.remove(start)
    return [start, *selected]


def _empty_slots() -> Dict[str, List[Dict[str, Any]]]:
    return {slot: [] for slot in TIME_SLOTS}


def _day_schedules(
    result: Dict[str, Any], days: int
) -> List[Dict[str, List[Dict[str, Any]]]]:
    """Per-day morning/afternoon/evening views of a solved city CSP."""
    if days > 1:
        return [result["days"][f"day_{d + 1}"] for d in range(days)]
    schedule = _empty_slots()
    for aid, entry in result["schedule"].items():
        schedule[entry["slot"]].append({"attraction_id": aid, **entry})
    return [schedule]


def _failure_note(result: Optional[Dict[str, Any]]) -> str:
    reason = (result or {}).get("failure_reason") or ""
    if reason.startswith("Budget"):
        return BUDGET_NOTE
    return OVERBOOKED_NOTE


def _build_leg(from_key: str, to_key: str) -> Dict[str, Any]:
    """Estimated intercity leg between consecutive city centers."""
    src, dst = CITIES[from_key], CITIES[to_key]
    distance = haversine(src.center_lat, src.center_lng, dst.center_lat, dst.center_lng)
    if distance < ROAD_MAX_KM:
        mode = "road"
        hours = distance / ROAD_SPEED_KMH
        cost = distance * ROAD_COST_PER_KM
    elif distance <= TRAIN_MAX_KM:
        mode = "train"
        hours = distance / TRAIN_SPEED_KMH
        cost = distance * TRAIN_COST_PER_KM
    else:
        mode = "flight"
        hours = distance / FLIGHT_SPEED_KMH + FLIGHT_OVERHEAD_H
        cost = distance * FLIGHT_COST_PER_KM
    return {
        "from_city": from_key,
        "to_city": to_key,
        "from_name": src.name,
        "to_name": dst.name,
        "distance_km": round(distance, 1),
        "mode": mode,
        "duration_min": int(round(hours * 60)),
        "est_cost_inr": int(round(cost)),
    }


def _explanation(
    city_names: List[str],
    legs: List[Dict[str, Any]],
    total_days: int,
    interests: Optional[List[str]],
    success: bool,
) -> str:
    route = " → ".join(city_names)
    if not success:
        return (
            f"We couldn't schedule any attractions on this {total_days}-day "
            f"route ({route}) within the given constraints. All travel times "
            f"and costs are estimates."
        )
    interest_txt = (
        f" matching your interests ({', '.join(interests)})" if interests else ""
    )
    parts = [
        f"Planned a {total_days}-day trip: {route}.",
        f"Each city's schedule packs the top-rated attractions{interest_txt} "
        f"that fit your daily time limit and remaining budget.",
    ]
    if legs:
        leg_txt = "; ".join(
            f"{leg['from_name']} → {leg['to_name']} by {leg['mode']} "
            f"(~{leg['distance_km']:.0f} km, ~{leg['duration_min']} min, "
            f"~Rs{leg['est_cost_inr']})"
            for leg in legs
        )
        parts.append(f"Intercity legs: {leg_txt}.")
    parts.append(
        "All travel times and costs are estimates; actual fares and "
        "durations may vary."
    )
    return " ".join(parts)


def plan_trip(
    cities: List[str],
    days_per_city: int = 1,
    budget_inr: float = 10000,
    interests: Optional[List[str]] = None,
    max_time_min: int = 480,
    start_city: Optional[str] = None,
    max_attractions_per_city: int = 6,
) -> Dict[str, Any]:
    """Plan a multi-city trip: per-city CSP schedules plus intercity legs.

    `cities` are resolved city keys in visit order; `max_time_min` is the
    per-day time budget. Cities that can't be scheduled are recorded with a
    note and skipped — the trip only fails if every city fails.
    """
    ordered = list(cities)
    if start_city is not None and start_city in ordered and ordered[0] != start_city:
        ordered.remove(start_city)
        ordered.insert(0, start_city)

    city_names = [CITIES[key].name for key in ordered]
    per_city_time = max_time_min * days_per_city
    days: List[Dict[str, Any]] = []
    remaining = float(budget_inr)
    scheduled_cost = 0.0
    scheduled_cities = 0

    for key, name in zip(ordered, city_names):
        ctx = get_context(key)
        selected = _select_attractions(
            ctx, interests, max_attractions_per_city, per_city_time
        )
        result: Optional[Dict[str, Any]] = None
        if selected:
            result = TouristCSP(
                attraction_ids=[a.id for a in selected],
                budget_inr=remaining,
                max_time_min=per_city_time,
                preferred_categories=interests,
                ctx=ctx,
                days=days_per_city,
            ).solve()

        if result is not None and result["success"]:
            scheduled_cities += 1
            scheduled_cost += result["total_cost"]
            remaining = max(0.0, remaining - result["total_cost"])
            schedules: List[Optional[Dict[str, Any]]] = _day_schedules(
                result, days_per_city
            )
            note = None
        else:
            note = NO_MATCH_NOTE if not selected else _failure_note(result)
            schedules = [None] * days_per_city

        for d in range(days_per_city):
            days.append(
                {
                    "day": len(days) + 1,
                    "city": key,
                    "city_name": name,
                    "schedule": schedules[d],
                    "note": note,
                }
            )

    legs = [_build_leg(a, b) for a, b in zip(ordered, ordered[1:])]
    success = scheduled_cities > 0
    return {
        "success": success,
        "cities": ordered,
        "city_names": city_names,
        "days": days,
        "legs": legs,
        "total_est_cost_inr": round(
            scheduled_cost + sum(leg["est_cost_inr"] for leg in legs), 2
        ),
        "total_distance_km": round(sum(leg["distance_km"] for leg in legs), 1),
        "explanation": _explanation(
            city_names, legs, len(days), interests, success
        ),
        "failure_reason": None if success else TRIP_FAILURE,
    }
