"""FastAPI service for OSRM-based SIGPAC access proposals."""

from __future__ import annotations

from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .access_config import AccessConfig, load_access_config
from .access_planner import AllNetworkRoutesBlockedError, AccessPlanningError, AccessProviderError, plan_access
from .coverage_connection import CoverageConnectionError, CoverageFieldMismatchError, connect_coverage
from .geozigzag_loader import DEFAULT_GEOZIGZAG_PATH, import_geozigzag
from .local_osm_access import plan_local_osm_access
from .local_road_graph import LocalRoadGraphDisconnectedError
from .osm_road_cache import LocalRoadDataError, LocalRoadLimitError, OSMRoadGraphCache, RoadGraphLoader


class Position(BaseModel):
    longitude: float = Field(ge=-180, le=180)
    latitude: float = Field(ge=-90, le=90)


class AccessRequest(BaseModel):
    start: Position
    destination: dict[str, Any]
    requestedEntry: Position | None = None
    obstacles: list[dict[str, Any]] = Field(default_factory=list, max_length=100)


class CoverageConnectionRequest(BaseModel):
    destination: dict[str, Any]
    coverageSource: dict[str, Any]
    entry: Position
    firstWaypoint: Position
    destinationId: str | None = None
    coverageMissionAreaId: str | None = None


def _point(point: tuple[float, float]) -> dict[str, Any]:
    latitude, longitude = point
    return {"type": "Feature", "properties": {}, "geometry": {"type": "Point", "coordinates": [longitude, latitude]}}


def create_app(
    config: AccessConfig | None = None,
    provider: Any | None = None,
    local_loader: RoadGraphLoader | None = None,
) -> FastAPI:
    settings = config or load_access_config()
    if provider is None:
        import_geozigzag(DEFAULT_GEOZIGZAG_PATH)
        from geozigzag.routing import OSRMClient  # noqa: PLC0415

        provider = OSRMClient(base_url=settings.osrm_base_url, timeout_s=settings.request_timeout_s)
    if local_loader is None:
        local_loader = OSMRoadGraphCache(
            settings.local_osm_cache_dir,
            settings.local_osm_max_edges,
            settings.local_osm_cache_ttl_days,
            settings.local_osm_timeout_s,
            settings.local_osm_max_cache_bytes,
            settings.local_osm_overpass_url,
            settings.local_osm_max_retries,
        )

    app = FastAPI(title="SIGPAC access routing API")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_credentials=True,
        allow_methods=["POST"],
        allow_headers=["*"],
    )

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.post("/access-route")
    def access_route(request: AccessRequest) -> dict[str, Any]:
        start = (request.start.latitude, request.start.longitude)
        requested = None if request.requestedEntry is None else (
            request.requestedEntry.latitude,
            request.requestedEntry.longitude,
        )
        try:
            plan = plan_access(start, request.destination, provider, settings, requested, request.obstacles)
        except AllNetworkRoutesBlockedError:
            try:
                plan = plan_local_osm_access(
                    start,
                    request.destination,
                    settings,
                    local_loader,
                    requested,
                    request.obstacles,
                )
            except LocalRoadDataError as error:
                raise HTTPException(status_code=503, detail={
                    "code": "local-network-data-unavailable",
                    "message": str(error),
                    "requestId": error.request_id,
                    "provider": error.provider,
                }) from error
            except LocalRoadLimitError as error:
                raise HTTPException(status_code=422, detail={
                    "code": "local-network-limits-exceeded", "message": str(error),
                }) from error
            except LocalRoadGraphDisconnectedError as error:
                raise HTTPException(status_code=422, detail={
                    "code": "local-network-disconnected", "message": str(error),
                }) from error
        except AccessProviderError as error:
            raise HTTPException(status_code=503, detail=str(error)) from error
        except AccessPlanningError as error:
            raise HTTPException(status_code=422, detail=str(error)) from error
        except Exception as error:
            raise HTTPException(status_code=503, detail=f"OSRM provider failed: {error}") from error

        route_coordinates = [[longitude, latitude] for latitude, longitude in plan.route_points]
        features = [
            {
                "type": "Feature",
                "properties": {
                    "kind": "network-route",
                    "distance_m": plan.route_distance_m,
                    "remaining_separation_m": plan.remaining_separation_m,
                    "remaining_separation_blocked_by_obstacles": plan.remaining_separation_blocked_by_obstacles,
                },
                "geometry": {"type": "LineString", "coordinates": route_coordinates},
            },
        ]
        for kind, point in (
            ("interior-reference", plan.interior_reference),
            ("proposed-entry", plan.entry),
            ("network-endpoint", plan.network_endpoint),
        ):
            feature = _point(point)
            feature["properties"] = {"kind": kind}
            features.append(feature)
        return {
            "type": "FeatureCollection",
            "features": features,
            "routeDistanceM": plan.route_distance_m,
            "remainingSeparationM": plan.remaining_separation_m,
            "requestedStart": _point(start)["geometry"],
            "requestedEntry": None if plan.requested_entry is None else _point(plan.requested_entry)["geometry"],
            "startSnapM": plan.start_snap_m,
            "endpointSnapM": plan.endpoint_snap_m,
            "candidatesConsidered": plan.candidates_considered,
            "candidatesAccepted": plan.candidates_accepted,
            "candidatesBlockedByObstacles": plan.candidates_blocked_by_obstacles,
            "remainingSeparationBlockedByObstacles": plan.remaining_separation_blocked_by_obstacles,
            "separationsBlockedByObstacles": plan.separations_blocked_by_obstacles,
            "routesConsidered": plan.routes_considered,
            "alternativesReturned": plan.alternatives_returned,
            "alternativesBlockedByObstacles": plan.alternatives_blocked_by_obstacles,
            "alternativesAccepted": plan.alternatives_accepted,
            "profile": settings.osrm_profile,
            "source": plan.source,
            "sourceDetails": plan.source_details,
        }

    @app.post("/coverage-connection")
    def coverage_connection(request: CoverageConnectionRequest) -> dict[str, Any]:
        if request.coverageMissionAreaId is not None and request.destinationId is not None and request.coverageMissionAreaId != request.destinationId:
            raise HTTPException(status_code=422, detail={"code": "coverage-field-mismatch", "message": "The loaded coverage identifier does not match the access destination."})
        try:
            coordinates, distance_m = connect_coverage(
                request.destination,
                request.coverageSource,
                (request.entry.longitude, request.entry.latitude),
                (request.firstWaypoint.longitude, request.firstWaypoint.latitude),
            )
        except CoverageFieldMismatchError as error:
            raise HTTPException(status_code=422, detail={"code": "coverage-field-mismatch", "message": str(error)}) from error
        except CoverageConnectionError as error:
            raise HTTPException(status_code=422, detail={"code": "coverage-connection-invalid", "message": str(error)}) from error
        return {"coordinates": coordinates, "distanceM": distance_m}

    return app


app = create_app()
