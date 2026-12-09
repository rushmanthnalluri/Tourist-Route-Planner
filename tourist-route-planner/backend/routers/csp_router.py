from fastapi import APIRouter, HTTPException
from typing import List, Optional
from pydantic import BaseModel, Field, field_validator, ValidationInfo
from enum import Enum

from backend.algorithms.co3_csp import TouristCSP, min_conflicts
from backend.data.city_context import get_context
from backend.data.locations import resolve_city, CITIES

router = APIRouter(prefix="/api/csp", tags=["CO3 CSP"])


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


class CSPAlgorithm(str, Enum):
    backtracking = "backtracking"
    min_conflicts = "min_conflicts"


class CSPRequest(BaseModel):
    city: str = "hyderabad"
    attraction_ids: List[int] = Field(..., min_length=1, max_length=30)
    budget_inr: float = Field(2000.0, gt=0)
    max_time_min: float = Field(480.0, gt=0)
    preferred_categories: Optional[List[str]] = None
    must_morning: Optional[List[int]] = None
    use_mrv: bool = True
    use_lcv: bool = True
    use_forward_checking: bool = True
    use_ac3: bool = True
    algorithm: CSPAlgorithm = CSPAlgorithm.backtracking

    @field_validator("city")
    @classmethod
    def validate_city(cls, v: str) -> str:
        return _resolve_city_field(v)

    @field_validator("attraction_ids")
    @classmethod
    def validate_attraction_ids(cls, v: List[int], info: ValidationInfo) -> List[int]:
        if len(v) != len(set(v)):
            raise ValueError("attraction_ids must be unique")
        attraction_map = get_context(info.data.get("city", "hyderabad")).attraction_map
        for aid in v:
            if aid not in attraction_map:
                raise ValueError(f"attraction_id {aid} does not exist")
        return v


@router.post("/schedule")
async def schedule(req: CSPRequest):
    ctx = get_context(req.city)
    if req.algorithm.value == "min_conflicts":
        result = min_conflicts(
            req.attraction_ids, req.budget_inr, req.max_time_min, ctx=ctx
        )
        return result

    csp = TouristCSP(
        attraction_ids=req.attraction_ids,
        budget_inr=req.budget_inr,
        max_time_min=req.max_time_min,
        preferred_categories=req.preferred_categories or [],
        must_morning=req.must_morning or [],
        ctx=ctx,
    )
    result = csp.solve(
        use_mrv=req.use_mrv,
        use_lcv=req.use_lcv,
        use_forward_checking=req.use_forward_checking,
        use_ac3=req.use_ac3,
    )
    return result


@router.get("/domains/{attraction_id}")
async def get_domains(attraction_id: int, city: str = "hyderabad"):
    ctx = get_context(_resolve_city_or_422(city))
    if attraction_id not in ctx.attraction_map:
        raise HTTPException(status_code=404, detail=f"Attraction {attraction_id} not found")
    csp = TouristCSP(attraction_ids=[attraction_id], ctx=ctx)
    return {
        "attraction_id": attraction_id,
        "domain": csp.domains.get(attraction_id, []),
        "city": ctx.info.name,
    }
