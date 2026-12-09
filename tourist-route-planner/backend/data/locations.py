from __future__ import annotations
import importlib
import pkgutil
from dataclasses import dataclass
from typing import Dict, List, Optional

from backend.data import cities as _cities_pkg
from backend.data.attraction import Attraction


@dataclass(frozen=True)
class CityInfo:
    key: str          # module/file key, e.g. "hyderabad"
    name: str         # display, e.g. "Hyderabad"
    state: str        # e.g. "Telangana"
    country: str = "India"
    center_lat: float = 0.0
    center_lng: float = 0.0
    aliases: tuple = ()


def _discover_cities() -> Dict[str, CityInfo]:
    """Auto-discover city modules under backend.data.cities."""
    found: Dict[str, CityInfo] = {}
    for mod_info in pkgutil.iter_modules(_cities_pkg.__path__):
        key = mod_info.name
        module = importlib.import_module(f"backend.data.cities.{key}")
        center_lat, center_lng = getattr(module, "CENTER", (0.0, 0.0))
        found[key] = CityInfo(
            key=key,
            name=module.CITY,
            state=module.STATE,
            center_lat=center_lat,
            center_lng=center_lng,
            aliases=tuple(getattr(module, "ALIASES", ())),
        )
    return found


CITIES: Dict[str, CityInfo] = _discover_cities()


def list_states() -> List[str]:
    """Unique, sorted list of states that have at least one city."""
    return sorted({info.state for info in CITIES.values()})


def resolve_city(name_or_alias: str) -> Optional[str]:
    """Case-insensitive match on key, name, or alias; returns the city key."""
    needle = name_or_alias.strip().lower()
    for key, info in CITIES.items():
        candidates = [key, info.name, *info.aliases]
        if any(needle == c.lower() for c in candidates):
            return key
    return None


def attractions_for(key: str) -> List[Attraction]:
    """Import the city module and return its ATTRACTIONS list."""
    if key not in CITIES:
        raise KeyError(
            f"Unknown city key {key!r}. Available: {', '.join(sorted(CITIES))}"
        )
    module = importlib.import_module(f"backend.data.cities.{key}")
    return module.ATTRACTIONS
