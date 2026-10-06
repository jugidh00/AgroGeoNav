from datetime import date
from pathlib import Path
from typing import Any
from uuid import uuid4

import openeo

from raster_storage import OUTPUTS_DIRECTORY, convert_to_cog, normalize_ndvi_nodata


COPERNICUS_OPENEO_URL = "https://openeo.dataspace.copernicus.eu"


class OpenEoConnectionError(Exception):
    """Connection or authentication with Copernicus Data Space failed."""


class OpenEoProcessingError(Exception):
    """The openEO batch job could not produce a GeoTIFF."""


def connect_to_copernicus() -> Any:
    try:
        connection = openeo.connect(COPERNICUS_OPENEO_URL)
        connection.authenticate_oidc()
        return connection
    except Exception as error:
        raise OpenEoConnectionError(
            "No se ha podido conectar o autenticar con Copernicus Data Space."
        ) from error


def calculate_ndvi(
    geometry: dict[str, Any],
    start_date: date,
    end_date: date,
) -> Path:
    connection = connect_to_copernicus()
    output_path = OUTPUTS_DIRECTORY / f"ndvi_{uuid4()}.tif"
    temporary_path = OUTPUTS_DIRECTORY / f".{output_path.stem}.download.tif"

    try:
        sentinel = connection.load_collection(
            "SENTINEL2_L2A",
            spatial_extent=geometry,
            temporal_extent=[start_date.isoformat(), end_date.isoformat()],
            bands=["B04", "B08"],
            max_cloud_cover=20,
        )
        ndvi = sentinel.ndvi(nir="B08", red="B04")
        ndvi_masked = ndvi.mask_polygon(mask=geometry)
        ndvi_final = ndvi_masked.reduce_temporal("median")

        OUTPUTS_DIRECTORY.mkdir(parents=True, exist_ok=True)
        job = ndvi_final.create_job(
            title=f"NDVI MissionArea {output_path.stem}",
            out_format="GTiff",
        )
        job.start_and_wait()
        job.get_results().download_file(str(temporary_path))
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
