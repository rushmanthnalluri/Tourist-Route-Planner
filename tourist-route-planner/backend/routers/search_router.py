from fastapi import APIRouter, HTTPException
from typing import List
from pydantic import BaseModel, Field, field_validator, ValidationInfo
from enum import Enum

from backend.models.state import TouristProblem
from backend.algorithms.co2_search import (
    astar,
    bfs,
    dfs,
    ucs,
    greedy,
    idastar,
    profile_all,
)
from backend.data.city_context import get_context
from backend.data.locations import resolve_city, CITIES
from backend.data.routing_service import routing_service

router = APIRouter(prefix="/api/search", tags=["CO2 Search"])


def _city_names() -> str:
    return ", ".join(info.name for info in CITIES.values())


def _resolve_city_field(v: str) -> str:
    key = resolve_city(v)
    if key is None:
        raise ValueError(f"Unknown city '{v}'. Available cities: {_city_names()}")
    return key


def _resolve_city_or_422(city: str) -> str:
    key = resolve_city(city)
    if key is None:
        raise HTTPException(
            status_code=422,
            detail=f"Unknown city '{city}'. Available cities: {_city_names()}",
        )
    return key


class SearchAlgorithm(str, Enum):
    astar = "astar"
    bfs = "bfs"
    dfs = "dfs"
    ucs = "ucs"
    greedy = "greedy"
    idastar = "idastar"
    all = "all"


class CostMode(str, Enum):
    distance = "distance"
    cost = "cost"
    time = "time"


class SearchRequest(BaseModel):
    city: str = "hyderabad"
    start_id: int
    goal_ids: List[int] = Field(..., min_length=1, max_length=30)
    budget_inr: float = Field(2000.0, gt=0)
    max_time_min: float = Field(480.0, gt=0)
    start_hour: float = 9.0
    algorithm: SearchAlgorithm = SearchAlgorithm.astar
    cost_mode: CostMode = CostMode.distance

    @field_validator("city")
    @classmethod
    def validate_city(cls, v: str) -> str:
        return _resolve_city_field(v)

    @field_validator("goal_ids")
    @classmethod
    def validate_goal_ids(cls, v: List[int], info: ValidationInfo) -> List[int]:
        if len(v) != len(set(v)):
            raise ValueError("goal_ids must be unique")
        attraction_map = get_context(info.data.get("city", "hyderabad")).attraction_map
        for gid in v:
            if gid not in attraction_map:
                raise ValueError(f"goal_id {gid} does not exist")
        return v

    @field_validator("start_id")
    @classmethod
    def validate_start_id(cls, v: int, info: ValidationInfo) -> int:
        attraction_map = get_context(info.data.get("city", "hyderabad")).attraction_map
        if v not in attraction_map:
            raise ValueError(f"start_id {v} does not exist")
        return v


def make_problem(req: SearchRequest) -> TouristProblem:
    return TouristProblem(
        start_id=req.start_id,
        goal_ids=req.goal_ids,
        must_visit=req.goal_ids,
        budget_inr=req.budget_inr,
        max_time_min=req.max_time_min,
        start_hour=req.start_hour,
        ctx=get_context(req.city),
    )


@router.post("/run")
async def run_search(req: SearchRequest):
    problem = make_problem(req)
    algo_map = {
        "astar": astar,
        "bfs": bfs,
        "dfs": dfs,
        "ucs": ucs,
        "greedy": greedy,
        "idastar": idastar,
    }
    if req.algorithm.value == "all":
        if len(req.goal_ids) > 8:
            raise HTTPException(
                status_code=400,
                detail="Compare All is limited to 8 goals to prevent server timeout. Please select fewer goals or run algorithms individually."
            )
        profile = profile_all(problem, req.cost_mode.value)
        return {"algorithm": "all", "profile": profile, "city": problem.ctx.info.name}

    algo_func = algo_map.get(req.algorithm.value)
    if not algo_func:
        raise HTTPException(status_code=400, detail="Unknown algorithm")

    # Defence-in-depth: per-algorithm goal count caps to prevent OOM / timeout crashes
    GOAL_LIMITS = {"idastar": 4, "dfs": 24, "bfs": 12, "ucs": 12, "astar": 18, "greedy": 24}
    goal_cap = GOAL_LIMITS.get(req.algorithm.value)
    if goal_cap and len(req.goal_ids) > goal_cap:
        raise HTTPException(
            status_code=400,
            detail=f"{req.algorithm.value.upper()} supports max {goal_cap} goals to prevent server overload. "
                   f"Select fewer goals or use A* / Greedy for larger routes."
        )

    result = algo_func(problem, req.cost_mode.value)
    return {
        "algorithm": req.algorithm,
        "success": result.success,
        "path": result.path,
        "path_names": [],
        "total_cost": result.total_cost,
        "total_time_min": result.total_time_min,
        "total_distance_km": result.total_distance_km,
        "nodes_expanded": result.nodes_expanded,
        "nodes_generated": result.nodes_generated,
        "peak_frontier_size": result.peak_frontier_size,
        "runtime_ms": result.runtime_ms,
        "trace": result.trace[:1500],
        "failure_reason": result.failure_reason,
        "city": problem.ctx.info.name,
    }


@router.post("/compare")
async def compare_algorithms(req: SearchRequest):
    if len(req.goal_ids) > 8:
        raise HTTPException(
            status_code=400,
            detail="Compare All is limited to 8 goals to prevent server timeout. Please select fewer goals or run algorithms individually."
        )
    problem = make_problem(req)
    profile = profile_all(problem, req.cost_mode.value)
    return {
        "comparison": profile,
        "cost_mode": req.cost_mode.value,
        "city": problem.ctx.info.name,
    }


@router.get("/live-traffic")
async def fetch_live_traffic(city: str = "hyderabad"):
    key = _resolve_city_or_422(city)
    success = await routing_service.fetch_live_traffic(key)
    if not success:
        raise HTTPException(
            status_code=500, detail="Failed to fetch live traffic from OSRM"
        )
    return {
        "message": "Live traffic updated successfully",
        "city": get_context(key).info.name,
    }
