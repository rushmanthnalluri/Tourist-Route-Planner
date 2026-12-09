from backend.algorithms.co4_decision import (
    UtilityFunction,
    MinimaxSolver,
    expected_utility,
    multi_agent_negotiate,
)
from fastapi import APIRouter, HTTPException
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field, field_validator, ValidationInfo
import sys
import os
from backend.data.city_context import get_context
from backend.data.locations import resolve_city, CITIES

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

router = APIRouter(prefix="/api/decision", tags=["CO4 Decision"])


def _city_names() -> str:
    return ", ".join(info.name for info in CITIES.values())


def _resolve_city_field(v: str) -> str:
    key = resolve_city(v)
    if key is None:
        raise ValueError(f"Unknown city '{v}'. Available cities: {_city_names()}")
    return key


def validate_attraction_ids(
    ids: List[int], field_name: str, city: str = "hyderabad"
) -> List[int]:
    if len(ids) != len(set(ids)):
        raise ValueError(f"{field_name} must be unique")
    attraction_map = get_context(city).attraction_map
    for aid in ids:
        if aid not in attraction_map:
            raise ValueError(f"{field_name} contains unknown attraction_id {aid}")
    return ids


class UtilityRequest(BaseModel):
    city: str = "hyderabad"
    path: List[int] = Field(..., min_length=1)
    total_cost: float = Field(..., ge=0)
    total_time_min: float = Field(..., ge=0)
    time_slot: str = "afternoon"
    preferred_categories: Optional[List[str]] = None
    budget_inr: float = Field(2000.0, gt=0)
    max_time_min: float = Field(480.0, gt=0)

    @field_validator("city")
    @classmethod
    def validate_city(cls, v: str) -> str:
        return _resolve_city_field(v)

    @field_validator("path")
    @classmethod
    def validate_path(cls, v: List[int], info: ValidationInfo) -> List[int]:
        return validate_attraction_ids(v, "path", info.data.get("city", "hyderabad"))


class MinimaxRequest(BaseModel):
    city: str = "hyderabad"
    attractions: List[int] = Field(..., min_length=1, max_length=30)
    depth_limit: int = Field(4, ge=1, le=8)
    budget_inr: float = Field(2000.0, gt=0)
    max_time_min: float = Field(480.0, gt=0)
    preferred_categories: Optional[List[str]] = None

    @field_validator("city")
    @classmethod
    def validate_city(cls, v: str) -> str:
        return _resolve_city_field(v)

    @field_validator("attractions")
    @classmethod
    def validate_attractions(cls, v: List[int], info: ValidationInfo) -> List[int]:
        return validate_attraction_ids(
            v, "attractions", info.data.get("city", "hyderabad")
        )


class ExpectedUtilityRequest(BaseModel):
    city: str = "hyderabad"
    attraction_ids: List[int] = Field(..., min_length=1, max_length=30)
    weather_prob_rain: float = Field(0.3, ge=0, le=1)
    preferred_categories: Optional[List[str]] = None
    budget_inr: float = Field(2000.0, gt=0)
    max_time_min: float = Field(480.0, gt=0)

    @field_validator("city")
    @classmethod
    def validate_city(cls, v: str) -> str:
        return _resolve_city_field(v)

    @field_validator("attraction_ids")
    @classmethod
    def validate_attraction_ids_field(
        cls, v: List[int], info: ValidationInfo
    ) -> List[int]:
        return validate_attraction_ids(
            v, "attraction_ids", info.data.get("city", "hyderabad")
        )


@router.post("/utility")
async def compute_utility(req: UtilityRequest):
    uf = UtilityFunction(
        preferred_categories=req.preferred_categories or [],
        budget_inr=req.budget_inr,
        max_time_min=req.max_time_min,
        ctx=get_context(req.city),
    )
    result = uf.evaluate(req.path, req.total_cost, req.total_time_min, req.time_slot)
    return result


@router.post("/minimax")
async def run_minimax(req: MinimaxRequest):
    uf = UtilityFunction(
        preferred_categories=req.preferred_categories or [],
        budget_inr=req.budget_inr,
        max_time_min=req.max_time_min,
        ctx=get_context(req.city),
    )
    solver = MinimaxSolver(
        attractions=req.attractions,
        utility_fn=uf,
        depth_limit=req.depth_limit,
        budget_inr=req.budget_inr,
        max_time_min=req.max_time_min,
    )
    return solver.solve()


@router.post("/expected-utility")
async def get_expected_utility(req: ExpectedUtilityRequest):
    uf = UtilityFunction(
        preferred_categories=req.preferred_categories,
        budget_inr=req.budget_inr,
        max_time_min=req.max_time_min,
        ctx=get_context(req.city),
    )
    return expected_utility(req.attraction_ids, uf, req.weather_prob_rain)


class NegotiateRequest(BaseModel):
    city: str = "hyderabad"
    routes: List[Dict[str, Any]] = Field(..., min_length=1)

    @field_validator("city")
    @classmethod
    def validate_city(cls, v: str) -> str:
        return _resolve_city_field(v)


@router.post("/negotiate")
async def run_negotiate(req: NegotiateRequest):
    # Filter out routes with missing/None paths to prevent TypeErrors in algorithm
    valid_routes = [r for r in req.routes if r.get("path") and len(r["path"]) > 0]
    if not valid_routes:
        raise HTTPException(
            status_code=400,
            detail="No valid routes with paths provided for negotiation.",
        )
    return multi_agent_negotiate(valid_routes, ctx=get_context(req.city))
