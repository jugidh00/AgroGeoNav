import math
from pathlib import Path

import numpy as np
import rasterio
from rasterio.shutil import copy as copy_raster


OUTPUTS_DIRECTORY = Path(__file__).resolve().parent / "outputs"
NDVI_NODATA = -9999.0


class RasterCogError(Exception):
    """The downloaded GeoTIFF could not be converted to a valid COG."""


def normalize_ndvi_nodata(raster_path: Path) -> None:
    """Replace masked and NaN pixels with an explicit Float32 NoData value."""
    try:
        with rasterio.open(raster_path, "r+") as raster:
            if raster.count != 1 or raster.dtypes[0] != "float32":
                raise RasterCogError("El GeoTIFF NDVI debe contener una única banda Float32.")

            values = raster.read(1)
            invalid_pixels = (raster.read_masks(1) == 0) | np.isnan(values)
            values[invalid_pixels] = np.float32(NDVI_NODATA)
            raster.write(values, 1)
            raster.nodata = NDVI_NODATA
    except RasterCogError:
        raise
    except Exception as error:
        raise RasterCogError("No se ha podido normalizar el NoData del raster NDVI.") from error


def convert_to_cog(source_path: Path, destination_path: Path) -> None:
    """Convert an openEO GeoTIFF to a lossless Cloud Optimized GeoTIFF."""
    try:
        with rasterio.open(source_path) as source:
            source_dtype = source.dtypes
            source_crs = source.crs
            source_transform = source.transform
            source_resolution = source.res
            source_nodata = source.nodata

            if not _same_nodata(source_nodata, NDVI_NODATA):
                raise RasterCogError("El GeoTIFF NDVI no tiene el NoData esperado.")

        copy_raster(
            source_path,
            destination_path,
            driver="COG",
            compress="DEFLATE",
        )

        with rasterio.open(destination_path) as cog:
            if cog.tags(ns="IMAGE_STRUCTURE").get("LAYOUT") != "COG":
                raise RasterCogError("El GeoTIFF generado no tiene estructura COG.")

            if (
                cog.dtypes != source_dtype
                or cog.crs != source_crs
                or cog.transform != source_transform
                or cog.res != source_resolution
                or not _same_nodata(cog.nodata, source_nodata)
            ):
                raise RasterCogError("El COG no conserva los metadatos del raster NDVI.")

            if cog.read(1, masked=True).mask is np.ma.nomask:
                raise RasterCogError("El COG NDVI no conserva la máscara NoData.")
    except RasterCogError:
        raise
    except Exception as error:
        raise RasterCogError("No se ha podido convertir el GeoTIFF NDVI a COG.") from error


def get_output_raster_path(filename: str) -> Path | None:
    """Return an existing TIFF inside outputs, rejecting traversal and symlinks."""
    requested_path = Path(filename)

    if requested_path.name != filename or requested_path.suffix.lower() != ".tif":
        return None

    outputs_path = OUTPUTS_DIRECTORY.resolve()
    raster_path = (outputs_path / requested_path).resolve()

    if raster_path.parent != outputs_path or not raster_path.is_file():
        return None

    return raster_path


def _same_nodata(first: float | None, second: float | None) -> bool:
    if first is None or second is None:
        return first is second

    return first == second or (math.isnan(first) and math.isnan(second))
