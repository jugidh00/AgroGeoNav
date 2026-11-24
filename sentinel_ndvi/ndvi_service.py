from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from http.client import IncompleteRead
import json
import math
from pathlib import Path
from time import sleep
from typing import Any
from urllib.error import URLError
from urllib.request import Request, urlopen
from uuid import uuid4

COPERNICUS_OPENEO_URL = "https://openeo.dataspace.copernicus.eu"
COPERNICUS_STAC_SEARCH_URL = "https://stac.dataspace.copernicus.eu/v1/search"
LOOKBACK_DAYS = 60
MAX_PARCEL_CLOUD_COVER = 20.0
CLOUD_SCL_CLASSES = frozenset({3, 8, 9, 10})
OUTPUTS_DIRECTORY = Path(__file__).resolve().parent / "outputs"


class OpenEoConnectionError(Exception):
    """Connection or authentication with Copernicus Data Space failed."""


class OpenEoProcessingError(Exception):
    """The openEO batch job could not produce a GeoTIFF."""


class NoValidAcquisitionError(Exception):
    """No Sentinel-2 acquisition meets the parcel cloud-cover threshold."""


@dataclass(frozen=True)
class SentinelAcquisition:
    timestamp: datetime

    @property
    def acquisition_date(self) -> date:
        return self.timestamp.date()


@dataclass(frozen=True)
class ParcelCloudCover:
    cloud_pixels: int
    valid_pixels: int
    percent: float


@dataclass(frozen=True)
class NdviResult:
    raster_path: Path
    acquisition_date: date
    cloud_cover_percent: float


def connect_to_copernicus() -> Any:
    try:
        import openeo

        connection = openeo.connect(COPERNICUS_OPENEO_URL)
        connection.authenticate_oidc()
        return connection
    except Exception as error:
        raise OpenEoConnectionError(
            "No se ha podido conectar o autenticar con Copernicus Data Space."
        ) from error


def find_sentinel_acquisitions(
    geometry: dict[str, Any], start_date: date, end_date: date
) -> list[SentinelAcquisition]:
    """Find L2A acquisition times without filtering on whole-scene cloud cover."""
    payload = {
        "collections": ["sentinel-2-l2a"],
        "intersects": geometry,
        "datetime": f"{start_date.isoformat()}T00:00:00Z/{end_date.isoformat()}T23:59:59Z",
        "limit": 100,
    }
    request = Request(
        COPERNICUS_STAC_SEARCH_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    try:
        for attempt, retry_delay in enumerate((0, 1, 2)):
            if retry_delay:
                sleep(retry_delay)

            try:
                with urlopen(request, timeout=30) as response:
                    features = json.load(response).get("features", [])
                break
            except IncompleteRead as error:
                if attempt == 2:
                    raise OpenEoProcessingError(
                        "La respuesta del catálogo STAC de Copernicus se interrumpió tras tres intentos."
                    ) from error
    except (URLError, OSError, ValueError) as error:
        raise OpenEoProcessingError(
            "No se han podido consultar las adquisiciones Sentinel-2 disponibles."
        ) from error

    timestamps = {
        _parse_stac_datetime(feature.get("properties", {}).get("datetime"))
        for feature in features
        if feature.get("properties", {}).get("datetime")
    }
    return [SentinelAcquisition(timestamp=value) for value in sorted(timestamps, reverse=True)]


def calculate_parcel_cloud_cover(scl_path: Path) -> ParcelCloudCover | None:
    """Calculate cloud cover from SCL pixels after the MissionArea mask is applied."""
    try:
        import rasterio

        with rasterio.open(scl_path) as source:
            scl = source.read(1, masked=True).compressed()
    except Exception as error:
        raise OpenEoProcessingError("No se ha podido leer la clasificación SCL descargada.") from error

    return _summarize_scl_values(scl)


def _summarize_scl_values(values: Any) -> ParcelCloudCover | None:
    valid_scl = [int(value) for value in values if math.isfinite(value) and value != 0]
    if not valid_scl:
        return None

    cloud_pixels = sum(value in CLOUD_SCL_CLASSES for value in valid_scl)
    valid_pixels = len(valid_scl)
    return ParcelCloudCover(
        cloud_pixels=cloud_pixels,
        valid_pixels=valid_pixels,
        percent=cloud_pixels / valid_pixels * 100,
    )


def calculate_ndvi(geometry: dict[str, Any]) -> NdviResult:
    today = date.today()
    start_date = today - timedelta(days=LOOKBACK_DAYS)
    connection = connect_to_copernicus()
    acquisitions = find_sentinel_acquisitions(geometry, start_date, today)

    for acquisition in acquisitions:
        cloud_cover = _calculate_acquisition_cloud_cover(connection, geometry, acquisition)
        if cloud_cover is not None and cloud_cover.percent < MAX_PARCEL_CLOUD_COVER:
            raster_path = _download_acquisition_ndvi(connection, geometry, acquisition)
            return NdviResult(
                raster_path=raster_path,
                acquisition_date=acquisition.acquisition_date,
                cloud_cover_percent=cloud_cover.percent,
            )

    raise NoValidAcquisitionError(
        f"No existe una adquisición Sentinel-2 válida en los últimos {LOOKBACK_DAYS} días "
        f"con nubosidad de parcela inferior al {MAX_PARCEL_CLOUD_COVER:g} %."
    )


def _calculate_acquisition_cloud_cover(
    connection: Any, geometry: dict[str, Any], acquisition: SentinelAcquisition
) -> ParcelCloudCover | None:
    temporary_path = OUTPUTS_DIRECTORY / f".scl_{uuid4()}.tif"

    try:
        scl = connection.load_collection(
            "SENTINEL2_L2A",
            spatial_extent=geometry,
            temporal_extent=_acquisition_temporal_extent(acquisition),
            bands=["SCL"],
        ).mask_polygon(mask=geometry)
        _download_geotiff(scl, temporary_path, f"SCL MissionArea {acquisition.timestamp.isoformat()}")
        return calculate_parcel_cloud_cover(temporary_path)
    except OpenEoProcessingError:
        raise
    except Exception as error:
        raise OpenEoProcessingError(
            "No se ha podido calcular la nubosidad SCL de una adquisición Sentinel-2."
        ) from error
    finally:
        temporary_path.unlink(missing_ok=True)


def _download_acquisition_ndvi(
    connection: Any, geometry: dict[str, Any], acquisition: SentinelAcquisition
) -> Path:
    output_path = OUTPUTS_DIRECTORY / f"ndvi_{uuid4()}.tif"
    temporary_path = OUTPUTS_DIRECTORY / f".{output_path.stem}.download.tif"

    try:
        from raster_storage import convert_to_cog, normalize_ndvi_nodata

        sentinel = connection.load_collection(
            "SENTINEL2_L2A",
            spatial_extent=geometry,
            temporal_extent=_acquisition_temporal_extent(acquisition),
            bands=["B04", "B08"],
        )
        ndvi = sentinel.ndvi(nir="B08", red="B04").mask_polygon(mask=geometry)

        _download_geotiff(ndvi, temporary_path, f"NDVI MissionArea {output_path.stem}")
        normalize_ndvi_nodata(temporary_path)
        convert_to_cog(temporary_path, output_path)
        return output_path
    except Exception as error:
        output_path.unlink(missing_ok=True)
        raise OpenEoProcessingError(
            "No se ha podido calcular o descargar el NDVI desde openEO."
        ) from error
    finally:
        temporary_path.unlink(missing_ok=True)


def _download_geotiff(cube: Any, destination: Path, title: str) -> None:
    OUTPUTS_DIRECTORY.mkdir(parents=True, exist_ok=True)
    job = cube.create_job(title=title, out_format="GTiff")
    job.start_and_wait()
    job.get_results().download_file(str(destination))


def _acquisition_temporal_extent(acquisition: SentinelAcquisition) -> list[str]:
    start = acquisition.timestamp
    end = start + timedelta(seconds=1)
    return [_format_openeo_datetime(start), _format_openeo_datetime(end)]


def _parse_stac_datetime(value: str) -> datetime:
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return parsed.astimezone(timezone.utc)


def _format_openeo_datetime(value: datetime) -> str:
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
