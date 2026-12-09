from typing import List, Dict, Optional, Tuple
from backend.data.repository import AbstractAttractionRepository
from backend.data.attraction_models import AttractionModel
from backend.data.city_context import get_context


class MemoryAttractionRepository(AbstractAttractionRepository):
    def __init__(self, city: str = "hyderabad"):
        self._ctx = get_context(city)

    def get_all_attractions(self) -> List[AttractionModel]:
        return [AttractionModel(**a.__dict__) for a in self._ctx.attraction_map.values()]

    def get_attraction(self, attraction_id: int) -> Optional[AttractionModel]:
        a = self._ctx.attraction_map.get(attraction_id)
        if a:
            return AttractionModel(**a.__dict__)
        return None

    def get_neighbors(
        self, attraction_id: int
    ) -> List[Tuple[int, float, float, float]]:
        return self._ctx.get_neighbors(attraction_id)

    def get_graph(self) -> Dict[int, List[Tuple[int, float, float, float]]]:
        return {aid: self._ctx.get_neighbors(aid) for aid in self._ctx.attraction_map.keys()}
