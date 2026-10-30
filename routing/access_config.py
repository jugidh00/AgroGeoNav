"""Configuration for the standalone SIGPAC access routing service."""

from __future__ import annotations

import os
from dataclasses import dataclass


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


@dataclass(frozen=True)
class AccessConfig:
    port: int
    osrm_base_url: str
    osrm_profile: str
    request_timeout_s: float
    total_timeout_s: float
    max_candidates: int
    max_workers: int
    max_start_snap_m: float
    max_remaining_separation_m: float
    separation_competition_m: float
    manual_point_max_offset_m: float
    dedupe_distance_m: float
    cors_origins: tuple[str, ...]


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
        max_workers=_int("ACCESS_MAX_WORKERS", 3, 1, 8),
        max_start_snap_m=_float("ACCESS_MAX_START_SNAP_M", 100.0, 0.0, 1000.0),
        max_remaining_separation_m=_float("ACCESS_MAX_REMAINING_SEPARATION_M", 50.0, 0.0, 500.0),
        separation_competition_m=_float("ACCESS_SEPARATION_COMPETITION_M", 10.0, 0.0, 100.0),
        manual_point_max_offset_m=_float("ACCESS_MANUAL_POINT_MAX_OFFSET_M", 250.0, 0.0, 1000.0),
        dedupe_distance_m=_float("ACCESS_DEDUPE_DISTANCE_M", 5.0, 0.1, 100.0),
        cors_origins=origins,
    )
