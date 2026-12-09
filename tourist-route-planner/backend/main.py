import sys
import os
from dotenv import load_dotenv

load_dotenv()
sys.setrecursionlimit(3000)  # Conservative limit — avoids C-stack overflows on production
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from backend.routers.hybrid_router import router as hybrid_router
from backend.routers.probabilistic_router import router as prob_router
from backend.routers.decision_router import router as decision_router
from backend.routers.csp_router import router as csp_router
from backend.routers.search_router import router as search_router
from backend.routers.trip_router import router as trip_router
from typing import Optional

from backend.data.hyderabad_attractions import ATTRACTIONS, ATTRACTION_MAP
from backend.data.city_context import get_context, all_city_keys
from backend.data.locations import (
    CITIES,
    attractions_for,
    list_states,
    resolve_city,
)
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi import FastAPI, HTTPException, Query, Request

app = FastAPI(
    title="YatraAI — India Travel Planner API",
    description=(
        "AI-powered multi-city travel planning across India using Search, "
        "CSP, Decision Theory & Probabilistic Reasoning"
    ),
    version="1.1.0",
)

# Load origins from .env or use defaults
allowed_origins_str = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://localhost:3000,https://rushmanthnalluri.github.io")
origins = [o.strip() for o in allowed_origins_str.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Strict-Transport-Security"] = (
        "max-age=31536000; includeSubDomains"
    )
    return response


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    is_debug = os.getenv("DEBUG", "false").lower() == "true"
    return JSONResponse(
        status_code=500,
        content={
            "message": "Internal server error occurred.",
            # Only expose raw exception details in debug/dev mode
            "details": str(exc) if is_debug else "Contact the administrator.",
        },
    )


app.include_router(search_router)
app.include_router(csp_router)
app.include_router(decision_router)
app.include_router(prob_router)
app.include_router(hybrid_router)
app.include_router(trip_router)


def _serialize_attraction(a) -> dict:
    """Full per-attraction payload shared by all data endpoints."""
    return {
        "id": a.id,
        "name": a.name,
        "lat": a.lat,
        "lng": a.lng,
        "entry_cost": a.entry_cost,
        "duration_min": a.duration_min,
        "category": a.category,
        "rating": a.rating,
        "opening_time": a.opening_time,
        "closing_time": a.closing_time,
        "description": a.description,
        "crowd_probs": a.crowd_probs,
        "weather_sensitivity": a.weather_sensitivity,
        "state": a.state,
        "city": a.city,
        "area": a.area,
        "tags": a.tags,
        "popularity": a.popularity,
    }


def _resolve_or_404(city: str) -> str:
    """Resolve a city key/name/alias or raise a friendly 404."""
    key = resolve_city(city)
    if key is None:
        raise HTTPException(
            status_code=404,
            detail=(
                f"Unknown city '{city}'. "
                f"Available cities: {', '.join(all_city_keys())}"
            ),
        )
    return key


@app.get("/api/attractions", tags=["Data"])
async def get_attractions(
    city: Optional[str] = None,
    state: Optional[str] = None,
    category: Optional[str] = None,
    q: Optional[str] = None,
    limit: Optional[int] = Query(default=None, ge=1),
    offset: int = Query(default=0, ge=0),
):
    if city is not None:
        attractions = list(attractions_for(_resolve_or_404(city)))
    elif state is not None:
        attractions = [
            a
            for info in CITIES.values()
            if info.state.lower() == state.lower()
            for a in attractions_for(info.key)
        ]
    else:
        attractions = list(ATTRACTIONS)

    if category is not None:
        attractions = [
            a for a in attractions if a.category.lower() == category.lower()
        ]
    if q is not None:
        needle = q.lower()
        attractions = [
            a
            for a in attractions
            if needle in a.name.lower()
            or needle in a.description.lower()
            or any(needle in tag.lower() for tag in a.tags)
        ]

    attractions = attractions[offset:]
    if limit is not None:
        attractions = attractions[:limit]

    return [_serialize_attraction(a) for a in attractions]


@app.get("/api/cities", tags=["Data"])
async def get_cities():
    result = []
    for key in all_city_keys():
        info = CITIES[key]
        result.append(
            {
                "key": info.key,
                "name": info.name,
                "state": info.state,
                "country": info.country,
                "center_lat": info.center_lat,
                "center_lng": info.center_lng,
                "attraction_count": len(attractions_for(info.key)),
            }
        )
    return result


@app.get("/api/states", tags=["Data"])
async def get_states():
    return {"states": list_states()}


@app.get("/api/cities/{city}/attractions", tags=["Data"])
async def get_city_attractions(city: str):
    key = _resolve_or_404(city)
    return [_serialize_attraction(a) for a in attractions_for(key)]


@app.get("/api/attractions/{attraction_id}", tags=["Data"])
async def get_attraction(attraction_id: int):
    a = ATTRACTION_MAP.get(attraction_id)
    if a is None:
        raise HTTPException(status_code=404, detail="Not found")
    return {
        "id": a.id,
        "name": a.name,
        "lat": a.lat,
        "lng": a.lng,
        "entry_cost": a.entry_cost,
        "duration_min": a.duration_min,
        "category": a.category,
        "rating": a.rating,
        "description": a.description,
        "crowd_probs": a.crowd_probs,
    }


@app.get("/api/graph", tags=["Data"])
async def get_graph(city: Optional[str] = None):
    key = _resolve_or_404(city) if city is not None else "hyderabad"
    graph = get_context(key).graph
    result = {}
    for node_id, neighbors in graph.items():
        result[node_id] = [
            {"to": n[0], "road_km": n[1], "time_min": n[2], "cost_inr": n[3]}
            for n in neighbors
        ]
    return result


@app.get("/api/distance/{id1}/{id2}", tags=["Data"])
async def get_distance(id1: int, id2: int, city: Optional[str] = None):
    key = _resolve_or_404(city) if city is not None else "hyderabad"
    ctx = get_context(key)
    if id1 not in ctx.attraction_map or id2 not in ctx.attraction_map:
        raise HTTPException(status_code=404, detail="Not found")
    return {
        "from": id1,
        "to": id2,
        "straight_line_km": round(ctx.straight_line_distance(id1, id2), 3),
    }


@app.get("/", tags=["Health"])
async def root():
    return {
        "status": "running",
        "message": "YatraAI — India Travel Planner API",
        "endpoints": [
            "/api/attractions",
            "/api/cities",
            "/api/states",
            "/api/cities/{city}/attractions",
            "/api/search/run",
            "/api/search/compare",
            "/api/csp/schedule",
            "/api/decision/utility",
            "/api/decision/minimax",
            "/api/decision/expected-utility",
            "/api/probabilistic/bayes-update",
            "/api/probabilistic/infer",
            "/api/probabilistic/hmm",
            "/api/hybrid/plan",
            "/api/trip/plan",
        ],
        "docs": "/docs",
    }


@app.get("/api/health", tags=["Health"])
async def health_check():
    """Lightweight health check — used by the frontend to verify connectivity."""
    return {"status": "ok"}
