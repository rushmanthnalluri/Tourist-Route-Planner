import httpx
import logging
import os
from typing import Dict, List, Tuple
from backend.data.city_context import get_context

logger = logging.getLogger(__name__)


class RoutingService:
    async def fetch_live_traffic(self, city: str = "hyderabad") -> bool:
        """
        Fetches a routing matrix from OSRM public API and updates the city's
        graph in place (for the default city this is the global GRAPH object).
        Returns True if successful, False otherwise.
        """
        import datetime
        from zoneinfo import ZoneInfo

        ctx = get_context(city)
        attractions = ctx.attractions

        # Build coordinates string for OSRM: "lon1,lat1;lon2,lat2;..."
        coords_list = []
        for a in attractions:
            coords_list.append(f"{a.lng},{a.lat}")

        coords_str = ";".join(coords_list)
        osrm_base = os.getenv("OSRM_BASE_URL", "http://router.project-osrm.org")
        url = f"{osrm_base}/table/v1/driving/{coords_str}?annotations=duration,distance"
        timeout_sec = float(os.getenv("ROUTING_TIMEOUT_SEC", 10.0))
        try:
            async with httpx.AsyncClient() as client:
                response = await client.get(url, timeout=timeout_sec)
                response.raise_for_status()
                data = response.json()

                if data.get("code") != "Ok":
                    logger.error(f"OSRM returned non-Ok code: {data.get('code')}")
                    return False

                distances = data["distances"]  # in meters
                durations = data["durations"]  # in seconds

                # Real-time live traffic simulation based on IST
                ist = ZoneInfo("Asia/Kolkata")
                now = datetime.datetime.now(ist)
                hour = now.hour

                traffic_mult = 1.0
                if 8 <= hour <= 11:
                    traffic_mult = 1.5  # Morning rush hour
                elif 17 <= hour <= 20:
                    traffic_mult = 1.8  # Evening rush hour
                elif 13 <= hour <= 15:
                    traffic_mult = 1.2  # Afternoon mild rush
                elif hour >= 22 or hour <= 6:
                    traffic_mult = 0.8  # Night clear roads

                new_graph: Dict[int, List[Tuple[int, float, float, float]]] = {
                    a.id: [] for a in attractions
                }

                auto_cost_per_km = 12.0

                for i, src in enumerate(attractions):
                    for j, dst in enumerate(attractions):
                        if i == j:
                            continue

                        dist_m = distances[i][j]
                        dur_s = durations[i][j]

                        # If OSRM can't find a route, it might return None or 0.
                        # Fallback to straight line if something goes wrong.
                        if dist_m is None or dur_s is None:
                            continue

                        road_km = round(dist_m / 1000.0, 2)
                        time_min = round((dur_s / 60.0) * traffic_mult, 1)
                        cost_inr = round(road_km * auto_cost_per_km, 0)

                        new_graph[src.id].append((dst.id, road_km, time_min, cost_inr))

                # Update the graph in place so existing imports in co2_search.py
                # (which hold the same dict object for the default city) see the new values
                ctx.graph.clear()
                ctx.graph.update(new_graph)
                logger.info(
                    f"Successfully updated graph for {ctx.info.name} with live OSRM traffic data. Traffic multiplier: {traffic_mult}x at {hour}:00 IST"
                )
                return True

        except Exception as e:
            logger.error(f"Failed to fetch live traffic from OSRM: {e}")
            return False


routing_service = RoutingService()
