from __future__ import annotations
from dataclasses import dataclass, field
from typing import Dict, List


@dataclass
class Attraction:
    id: int
    name: str
    lat: float
    lng: float
    entry_cost: float
    duration_min: int
    category: str
    rating: float
    opening_time: int
    closing_time: int
    description: str
    crowd_probs: Dict[str, float] = field(default_factory=dict)
    weather_sensitivity: float = 0.3
    state: str = ""
    city: str = ""
    area: str = ""
    tags: List[str] = field(default_factory=list)
    popularity: float = 0.0

    def is_open(self, hour: int) -> bool:
        return self.opening_time <= hour < self.closing_time

    def __repr__(self) -> str:
        return f"Attraction({self.id}: {self.name})"
