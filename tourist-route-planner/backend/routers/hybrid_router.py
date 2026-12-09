from fastapi import APIRouter
from typing import List, Optional
from pydantic import BaseModel, Field, field_validator, ValidationInfo
from enum import Enum
from backend.algorithms.co6_hybrid import HybridTouristPlanner
from backend.data.city_context import get_context
from backend.data.locations import resolve_city, CITIES

router = APIRouter(prefix="/api/hybrid", tags=["CO6 Hybrid"])


def _city_names() -> str:
    return ", ".join(info.name for info in CITIES.values())


def _resolve_city_field(v: str) -> str:
    key = resolve_city(v)
    if key is None:
        raise ValueError(f"Unknown city '{v}'. Available cities: {_city_names()}")
    return key


class CostMode(str, Enum):
    distance = "distance"
    cost = "cost"
    time = "time"


class HybridRequest(BaseModel):
    city: str = "hyderabad"
    start_id: int
    goal_ids: List[int] = Field(..., min_length=1, max_length=30)
    budget_inr: float = Field(2000.0, gt=0)
    max_time_min: float = Field(480.0, gt=0)
    start_hour: float = 9.0
    preferred_categories: Optional[List[str]] = None
    avoid_crowds: bool = False
    weather: str = "sunny"
    day_type: str = "weekday"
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


@router.post("/plan")
async def hybrid_plan(req: HybridRequest):
    planner = HybridTouristPlanner(
        start_id=req.start_id,
        goal_ids=req.goal_ids,
        budget_inr=req.budget_inr,
        max_time_min=req.max_time_min,
        start_hour=req.start_hour,
        preferred_categories=req.preferred_categories,
        avoid_crowds=req.avoid_crowds,
        weather=req.weather,
        day_type=req.day_type,
        cost_mode=req.cost_mode.value,
        ctx=get_context(req.city),
    )
    return planner.run()
