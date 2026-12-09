from fastapi import APIRouter
from typing import List, Optional
from pydantic import BaseModel, Field, field_validator, ValidationInfo

from backend.algorithms.trip_planner import plan_trip
from backend.data.locations import resolve_city, CITIES

router = APIRouter(prefix="/api/trip", tags=["Trip Planner"])


def _city_names() -> str:
    return ", ".join(info.name for info in CITIES.values())


def _resolve_city_field(v: str) -> str:
    key = resolve_city(v)
    if key is None:
        raise ValueError(f"Unknown city '{v}'. Available cities: {_city_names()}")
    return key


class TripRequest(BaseModel):
    cities: List[str] = Field(..., min_length=2, max_length=5)
    days_per_city: int = Field(1, ge=1, le=3)
    budget_inr: float = Field(10000.0, gt=0)
    interests: Optional[List[str]] = None
    max_time_min: int = Field(480, ge=60, le=960)
    start_city: Optional[str] = None
    max_attractions_per_city: int = Field(6, ge=1, le=12)

    @field_validator("cities")
    @classmethod
    def validate_cities(cls, v: List[str]) -> List[str]:
        keys = [_resolve_city_field(c) for c in v]
        if len(set(keys)) != len(keys):
            raise ValueError("cities must be unique")
        return keys

    @field_validator("start_city")
    @classmethod
    def validate_start_city(
        cls, v: Optional[str], info: ValidationInfo
    ) -> Optional[str]:
        if v is None:
            return v
        key = _resolve_city_field(v)
        if key not in info.data.get("cities", []):
            raise ValueError(f"start_city '{v}' must be one of the trip cities")
        return key


@router.post("/plan")
async def trip_plan(req: TripRequest):
    return plan_trip(
        cities=req.cities,
        days_per_city=req.days_per_city,
        budget_inr=req.budget_inr,
        interests=req.interests,
        max_time_min=req.max_time_min,
        start_city=req.start_city,
        max_attractions_per_city=req.max_attractions_per_city,
    )
