"""Bounded OpenStreetMap road-graph acquisition and persistent local cache."""

from __future__ import annotations

import hashlib
import json
import logging
import math
import re
import threading
import time
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any, Protocol
from urllib.parse import parse_qs

import networkx as nx


class LocalRoadDataError(RuntimeError):
    """The local OSM graph could not be loaded or downloaded."""

    def __init__(self, message: str, request_id: str | None = None, provider: str | None = None) -> None:
        super().__init__(message)
        self.request_id = request_id
        self.provider = provider


class LocalRoadLimitError(RuntimeError):
    """The requested local OSM extent exceeds a configured bound."""


@dataclass(frozen=True)
class RoadGraphLoad:
    graph: nx.MultiDiGraph
    source: str
    downloaded_at: str
    bbox: tuple[float, float, float, float]


class RoadGraphLoader(Protocol):
    def load(self, bbox: tuple[float, float, float, float]) -> RoadGraphLoad:
        """Load a WGS84 graph covering ``(west, south, east, north)``."""


ROAD_FILTER = '["highway"~"primary|secondary|tertiary|unclassified|residential|service|track"]'
ROAD_POLICY_VERSION = "agricultural-access-v1"
_CACHE_LOCK = threading.Lock()
_MEMORY_CACHE_MAX_GRAPHS = 4
LOGGER = logging.getLogger(__name__)


def _covers(outer: tuple[float, float, float, float], inner: tuple[float, float, float, float]) -> bool:
    return outer[0] <= inner[0] and outer[1] <= inner[1] and outer[2] >= inner[2] and outer[3] >= inner[3]


class OSMRoadGraphCache:
    """Use GraphML plus metadata rather than treating OSMnx's HTTP cache as data cache."""

    def __init__(
        self,
        cache_dir: str,
        max_edges: int,
        ttl_days: int,
        timeout_s: float = 20.0,
        max_cache_bytes: int = 500 * 1024 * 1024,
        overpass_url: str = "https://overpass-api.de/api",
        max_retries: int = 2,
    ) -> None:
        self.cache_dir = Path(cache_dir)
        self.max_edges = max_edges
        self.ttl = timedelta(days=ttl_days)
        self.timeout_s = timeout_s
        # Overpass QL accepts integer seconds only, while application settings
        # intentionally allow fractional seconds.
        self.overpass_timeout_s = max(1, math.ceil(timeout_s))
        self.max_cache_bytes = max_cache_bytes
        self.overpass_url = overpass_url.rstrip("/")
        self.max_retries = max_retries
        self._memory_cache: dict[tuple[float, float, float, float], RoadGraphLoad] = {}

    def load(self, bbox: tuple[float, float, float, float]) -> RoadGraphLoad:
        self._validate_bbox(bbox)
        with _CACHE_LOCK:
            in_memory = self._load_from_memory(bbox)
            if in_memory is not None:
                return in_memory
            cached = self._load_cached(bbox)
            loaded = cached if cached is not None else self._download_and_store(bbox)
            self._store_in_memory(loaded)
            return loaded

    def _load_from_memory(self, bbox: tuple[float, float, float, float]) -> RoadGraphLoad | None:
        candidates = [
            loaded for cached_bbox, loaded in self._memory_cache.items()
            if _covers(cached_bbox, bbox)
        ]
        if not candidates:
            return None
        return min(
            candidates,
            key=lambda loaded: (loaded.bbox[2] - loaded.bbox[0]) * (loaded.bbox[3] - loaded.bbox[1]),
        )

    def _store_in_memory(self, loaded: RoadGraphLoad) -> None:
        self._memory_cache[loaded.bbox] = loaded
        while len(self._memory_cache) > _MEMORY_CACHE_MAX_GRAPHS:
            self._memory_cache.pop(next(iter(self._memory_cache)))

    @staticmethod
    def _validate_bbox(bbox: tuple[float, float, float, float]) -> None:
        west, south, east, north = bbox
        if not (-180 <= west < east <= 180 and -90 <= south < north <= 90):
            raise LocalRoadLimitError("The requested local OSM extent is not a valid WGS84 bounding box.")

    def _load_cached(self, bbox: tuple[float, float, float, float]) -> RoadGraphLoad | None:
        if not self.cache_dir.exists():
            return None
        now = datetime.now(UTC)
        candidates: list[tuple[float, Path, dict[str, Any]]] = []
        for metadata_path in self.cache_dir.glob("*.json"):
            try:
                metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
                cached_bbox = tuple(float(value) for value in metadata["bbox"])
                downloaded_at = datetime.fromisoformat(metadata["downloadedAt"])
                if (
                    metadata.get("policyVersion") == ROAD_POLICY_VERSION
                    and len(cached_bbox) == 4
                    and _covers(cached_bbox, bbox)
                    and now - downloaded_at <= self.ttl
                    and metadata_path.with_suffix(".graphml").exists()
                ):
                    area = (cached_bbox[2] - cached_bbox[0]) * (cached_bbox[3] - cached_bbox[1])
                    candidates.append((area, metadata_path, metadata))
            except (KeyError, TypeError, ValueError, OSError, json.JSONDecodeError):
                continue
        if not candidates:
            return None
        _, metadata_path, metadata = min(candidates, key=lambda candidate: candidate[0])
        try:
            import osmnx as ox

            graph = ox.load_graphml(metadata_path.with_suffix(".graphml"))
        except Exception as error:
            raise LocalRoadDataError("The cached local OSM graph could not be read.") from error
        return RoadGraphLoad(
            graph=graph,
            source="local-osm-cache",
            downloaded_at=str(metadata["downloadedAt"]),
            bbox=tuple(float(value) for value in metadata["bbox"]),
        )

    def _download_and_store(self, bbox: tuple[float, float, float, float]) -> RoadGraphLoad:
        request_id = uuid.uuid4().hex[:12]
        started_at = time.monotonic()
        request_trace: dict[str, object] = {}
        try:
            import osmnx as ox

            self._configure_osmnx(ox, request_trace, started_at)
            graph = self._download_graph(ox, bbox, request_id)
        except Exception as error:
            context = self._download_error_context(
                error, bbox, request_id, time.monotonic() - started_at, request_trace,
            )
            LOGGER.exception("OpenStreetMap download failed: %s", context)
            raise LocalRoadDataError(
                f"OpenStreetMap data could not be downloaded for the local routing extent (request {request_id}).",
                request_id=request_id,
                provider=self.overpass_url,
            ) from error
        LOGGER.info(
            "OpenStreetMap download completed request_id=%s provider=%s query=%r http_status=%s duration_s=%.3f",
            request_id,
            self.overpass_url,
            request_trace.get("query"),
            request_trace.get("http_status"),
            time.monotonic() - started_at,
        )
        if graph.number_of_edges() > self.max_edges:
            raise LocalRoadLimitError(
                f"The local OSM graph has {graph.number_of_edges()} edges, exceeding the configured limit of {self.max_edges}.",
            )
        if not graph.number_of_edges():
            raise LocalRoadDataError("OpenStreetMap returned no eligible road edges in the local routing extent.")

        downloaded_at = datetime.now(UTC).isoformat()
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        key = hashlib.sha256(json.dumps({"bbox": bbox, "policy": ROAD_POLICY_VERSION}, sort_keys=True).encode()).hexdigest()[:16]
        graph_path = self.cache_dir / f"{key}.graphml"
        metadata_path = self.cache_dir / f"{key}.json"
        try:
            ox.save_graphml(graph, graph_path)
            metadata_path.write_text(json.dumps({
                "bbox": bbox,
                "downloadedAt": downloaded_at,
                "policyVersion": ROAD_POLICY_VERSION,
                "edgeCount": graph.number_of_edges(),
                "attribution": "OpenStreetMap contributors, ODbL 1.0",
            }, indent=2, sort_keys=True), encoding="utf-8")
            self._prune_cache()
        except OSError as error:
            raise LocalRoadDataError("The local OSM graph could not be saved to cache.") from error
        return RoadGraphLoad(graph=graph, source="openstreetmap-overpass", downloaded_at=downloaded_at, bbox=bbox)

    def _configure_osmnx(self, ox: Any, request_trace: dict[str, object], started_at: float) -> None:
        def log_response(response: Any, *args: object, **kwargs: object) -> Any:
            request = getattr(response, "request", None)
            body = getattr(request, "body", "")
            if isinstance(body, bytes):
                body = body.decode("utf-8", errors="replace")
            query = parse_qs(body).get("data", [None])[0] if isinstance(body, str) else None
            request_trace["query"] = query
            request_trace["http_status"] = getattr(response, "status_code", None)
            LOGGER.info(
                "OpenStreetMap Overpass response provider=%s query=%r http_status=%s duration_s=%.3f",
                self.overpass_url,
                query,
                request_trace["http_status"],
                time.monotonic() - started_at,
            )
            return response

        ox.settings.requests_timeout = self.overpass_timeout_s
        ox.settings.overpass_url = self.overpass_url
        # The status endpoint is intermittently unavailable on this network.
        # Requests remain serialized and cached, so skip only this preflight probe.
        ox.settings.overpass_rate_limit = False
        ox.settings.cache_folder = str(self.cache_dir / "http")
        ox.settings.use_cache = True
        ox.settings.useful_tags_way = sorted(set(ox.settings.useful_tags_way) | {
            "access", "vehicle", "motor_vehicle", "oneway", "bridge", "tunnel", "layer",
            "surface", "tracktype", "maxwidth", "maxheight", "maxweight",
        })
        requests_kwargs = dict(getattr(ox.settings, "requests_kwargs", {}))
        hooks = dict(requests_kwargs.get("hooks", {}))
        response_hooks = hooks.get("response", [])
        if not isinstance(response_hooks, list):
            response_hooks = [response_hooks]
        hooks["response"] = [*response_hooks, log_response]
        ox.settings.requests_kwargs = {**requests_kwargs, "hooks": hooks}

    def _download_error_context(
        self,
        error: BaseException,
        bbox: tuple[float, float, float, float],
        request_id: str,
        duration_s: float,
        request_trace: dict[str, object],
    ) -> dict[str, object]:
        response = self._response_from_error(error)
        return {
            "request_id": request_id,
            "provider": self.overpass_url,
            "bbox": bbox,
            "filter": ROAD_FILTER,
            "timeout_s": self.overpass_timeout_s,
            "query": request_trace.get("query"),
            "duration_s": round(duration_s, 3),
            "exception_type": type(error).__name__,
            "exception": str(error),
            "http_status": getattr(response, "status_code", None) or self._http_status_from_error(error),
            "response_url": getattr(response, "url", None),
            "response_body": getattr(response, "text", "")[:500] if response is not None else None,
        }

    @staticmethod
    def _response_from_error(error: BaseException) -> object | None:
        seen: set[int] = set()
        current: BaseException | None = error
        while current is not None and id(current) not in seen:
            seen.add(id(current))
            response = getattr(current, "response", None)
            if response is not None:
                return response
            current = current.__cause__ or current.__context__
        return None

    @staticmethod
    def _http_status_from_error(error: BaseException) -> int | None:
        match = re.search(r"\b([1-5]\d{2})\b", str(error))
        return int(match.group(1)) if match is not None else None

    def _download_graph(self, ox: Any, bbox: tuple[float, float, float, float], request_id: str) -> nx.MultiDiGraph:
        for attempt in range(self.max_retries + 1):
            try:
                return ox.graph_from_bbox(
                    bbox,
                    custom_filter=ROAD_FILTER,
                    simplify=False,
                    retain_all=True,
                    truncate_by_edge=True,
                )
            except Exception as error:
                status = self._http_status_from_error(error)
                retriable = status in {429, 502, 503, 504} or "timed out" in str(error).lower()
                if not retriable or attempt == self.max_retries:
                    raise
                delay_s = 2 ** attempt
                LOGGER.warning(
                    "Retrying transient OpenStreetMap failure request_id=%s provider=%s bbox=%s attempt=%s/%s status=%s delay_s=%s error=%s",
                    request_id,
                    self.overpass_url,
                    bbox,
                    attempt + 1,
                    self.max_retries + 1,
                    status,
                    delay_s,
                    error,
                )
                time.sleep(delay_s)

    def _prune_cache(self) -> None:
        files = [path for path in self.cache_dir.glob("*") if path.suffix in {".graphml", ".json"}]
        total = sum(path.stat().st_size for path in files)
        for graph_path in sorted(self.cache_dir.glob("*.graphml"), key=lambda path: path.stat().st_mtime):
            if total <= self.max_cache_bytes:
                break
            metadata_path = graph_path.with_suffix(".json")
            for path in (graph_path, metadata_path):
                if path.exists():
                    total -= path.stat().st_size
                    path.unlink()
