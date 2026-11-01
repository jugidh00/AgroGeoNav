"""Configuration for the standalone SIGPAC access routing service."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


def _int(name: str, default: int, minimum: int, maximum: int) -> int:
    value = int(os.getenv(name, str(default)))
    if not minimum <= value <= maximum:
        raise ValueError(f"{name} must be between {minimum} and {maximum}.")
    return value


def _float(name: str, default: float, minimum: float, maximum: float) -> float:
    value = float(os.getenv(name, str(default)))
    if not minimum <= value <= maximum:
        raise ValueError(f"{name} must be between {minimum} and {maximum}.")
    return value


def _bool(name: str, default: bool) -> bool:
    value = os.getenv(name, str(default)).strip().lower()
    if value not in {"true", "false"}:
        raise ValueError(f"{name} must be true or false.")
    return value == "true"


@dataclass(frozen=True)
class AccessConfig:
    port: int
    osrm_base_url: str
    osrm_profile: str
    request_timeout_s: float
    total_timeout_s: float
    max_candidates: int
    max_alternatives: int
    max_workers: int
    max_start_snap_m: float
    max_remaining_separation_m: float
    separation_competition_m: float
    manual_point_max_offset_m: float
    dedupe_distance_m: float
    cors_origins: tuple[str, ...]
    local_osm_enabled: bool = True
    local_osm_cache_dir: str = ""
    local_osm_buffer_m: float = 1_000.0
    local_osm_max_direct_distance_m: float = 10_000.0
    local_osm_max_area_km2: float = 36.0
    local_osm_max_edges: int = 50_000
    local_osm_cache_ttl_days: int = 30
    local_osm_timeout_s: float = 45.0
    local_osm_max_cache_bytes: int = 500 * 1024 * 1024
    local_osm_overpass_url: str = "https://overpass-api.de/api"
    local_osm_max_retries: int = 2


def load_access_config() -> AccessConfig:
    profile = os.getenv("ACCESS_OSRM_PROFILE", "driving").strip()
    if not profile:
        raise ValueError("ACCESS_OSRM_PROFILE must not be empty.")
    origins = tuple(origin.strip() for origin in os.getenv(
        "ACCESS_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",") if origin.strip())
    return AccessConfig(
        port=_int("ACCESS_ROUTING_PORT", 8001, 1, 65535),
        osrm_base_url=os.getenv("ACCESS_OSRM_BASE_URL", "https://router.project-osrm.org").rstrip("/"),
        osrm_profile=profile,
        request_timeout_s=_float("ACCESS_OSRM_TIMEOUT_S", 8.0, 0.1, 60.0),
        total_timeout_s=_float("ACCESS_TOTAL_TIMEOUT_S", 30.0, 1.0, 120.0),
        max_candidates=_int("ACCESS_MAX_CANDIDATES", 12, 3, 24),
        max_alternatives=_int("ACCESS_OSRM_ALTERNATIVES", 2, 0, 4),
        max_workers=_int("ACCESS_MAX_WORKERS", 3, 1, 8),
        max_start_snap_m=_float("ACCESS_MAX_START_SNAP_M", 100.0, 0.0, 1000.0),
        max_remaining_separation_m=_float("ACCESS_MAX_REMAINING_SEPARATION_M", 50.0, 0.0, 500.0),
        separation_competition_m=_float("ACCESS_SEPARATION_COMPETITION_M", 10.0, 0.0, 100.0),
        manual_point_max_offset_m=_float("ACCESS_MANUAL_POINT_MAX_OFFSET_M", 250.0, 0.0, 1000.0),
        dedupe_distance_m=_float("ACCESS_DEDUPE_DISTANCE_M", 5.0, 0.1, 100.0),
        cors_origins=origins,
        local_osm_enabled=_bool("ACCESS_LOCAL_OSM_ENABLED", True),
        local_osm_cache_dir=os.getenv(
            "ACCESS_LOCAL_OSM_CACHE_DIR", str(Path(__file__).resolve().parent / "cache" / "osm"),
        ),
        local_osm_buffer_m=_float("ACCESS_LOCAL_OSM_BUFFER_M", 1_000.0, 100.0, 5_000.0),
        local_osm_max_direct_distance_m=_float("ACCESS_LOCAL_OSM_MAX_DIRECT_DISTANCE_M", 10_000.0, 100.0, 50_000.0),
        local_osm_max_area_km2=_float("ACCESS_LOCAL_OSM_MAX_AREA_KM2", 36.0, 1.0, 100.0),
        local_osm_max_edges=_int("ACCESS_LOCAL_OSM_MAX_EDGES", 50_000, 100, 250_000),
        local_osm_cache_ttl_days=_int("ACCESS_LOCAL_OSM_CACHE_TTL_DAYS", 30, 1, 365),
        local_osm_timeout_s=_float("ACCESS_LOCAL_OSM_TIMEOUT_S", 45.0, 1.0, 60.0),
        local_osm_max_cache_bytes=_int("ACCESS_LOCAL_OSM_MAX_CACHE_BYTES", 500 * 1024 * 1024, 1_000_000, 2_000_000_000),
        local_osm_overpass_url=os.getenv("ACCESS_LOCAL_OSM_OVERPASS_URL", "https://overpass-api.de/api").rstrip("/"),
        local_osm_max_retries=_int("ACCESS_LOCAL_OSM_MAX_RETRIES", 2, 0, 4),
    )
