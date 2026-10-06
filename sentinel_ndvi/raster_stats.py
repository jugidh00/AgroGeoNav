from dataclasses import dataclass
from pathlib import Path

import numpy as np
import rasterio


class RasterStatisticsError(Exception):
    """The downloaded raster cannot provide NDVI statistics."""


@dataclass(frozen=True)
class RasterStatistics:
    ndvi_min: float
    ndvi_max: float
    ndvi_mean: float
    ndvi_median: float
    valid_pixels: int
    total_pixels: int
    width: int
    height: int
    resolution_x: float
    resolution_y: float
    crs: str | None


def read_ndvi_statistics(raster_path: Path) -> RasterStatistics:
    try:
        with rasterio.open(raster_path) as source:
            ndvi = source.read(1, masked=True)
            values = ndvi.compressed()
            valid_values = values[np.isfinite(values)]

            if valid_values.size == 0:
                raise RasterStatisticsError(
                    "El GeoTIFF no contiene píxeles NDVI válidos para la geometría y el periodo solicitados."
                )

            return RasterStatistics(
                ndvi_min=float(valid_values.min()),
                ndvi_max=float(valid_values.max()),
                ndvi_mean=float(valid_values.mean()),
                ndvi_median=float(np.median(valid_values)),
                valid_pixels=int(valid_values.size),
                total_pixels=int(ndvi.size),
                width=source.width,
                height=source.height,
                resolution_x=float(source.res[0]),
                resolution_y=float(source.res[1]),
                crs=source.crs.to_string() if source.crs else None,
            )
    except RasterStatisticsError:
        raise
    except Exception as error:
        raise RasterStatisticsError(
            "No se ha podido leer el GeoTIFF generado por openEO."
        ) from error
