from typing import Any, Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, validator

from api_config import LOCAL_CORS_ORIGINS

from ndvi_service import (
    OpenEoConnectionError,
    NoValidAcquisitionError,
    OpenEoProcessingError,
    calculate_ndvi,
)
from raster_stats import RasterStatisticsError, read_ndvi_statistics
from raster_storage import get_output_raster_path

app = FastAPI(
    title="TFG Sentinel NDVI API"
)

# Permitimos llamadas desde la aplicación local
app.add_middleware(
    CORSMiddleware,
    allow_origins=LOCAL_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class MissionAreaRequest(BaseModel):
    geometry: dict[str, Any]


class PolygonGeometry(BaseModel):
    type: Literal["Polygon"]
    coordinates: list[list[list[float]]]

    @validator("coordinates")
    def validate_coordinates(cls, coordinates: list[list[list[float]]]) -> list[list[list[float]]]:
        if not coordinates:
            raise ValueError("El polígono no contiene coordenadas")

        for ring in coordinates:
            if not ring:
                raise ValueError("El polígono contiene un anillo vacío")
            if any(len(position) < 2 for position in ring):
                raise ValueError("Cada coordenada debe incluir longitud y latitud")

        return coordinates


class NdviRequest(BaseModel):
    geometry: PolygonGeometry


@app.get("/")
def root():
    return {
        "message": "API NDVI funcionando"
    }


@app.post("/mission-area/validate")
def validate_mission_area(request: MissionAreaRequest):

    geometry = request.geometry

    if geometry.get("type") != "Polygon":
        raise HTTPException(
            status_code=400,
            detail="La geometría debe ser Polygon"
        )

    coordinates = geometry.get("coordinates")

    if not coordinates:
        raise HTTPException(
            status_code=400,
            detail="El polígono no contiene coordenadas"
        )

    rings = len(coordinates)

    vertices = sum(
        len(ring)
        for ring in coordinates
    )

    return {
        "valid": True,
        "type": geometry["type"],
        "rings": rings,
        "vertices": vertices
    }


@app.get("/rasters/{filename}")
def get_raster(filename: str):
    raster_path = get_output_raster_path(filename)

    if raster_path is None:
        raise HTTPException(status_code=404, detail="Raster no encontrado.")

    return FileResponse(raster_path, media_type="image/tiff")


@app.post("/ndvi")
def calculate_mission_area_ndvi(request: NdviRequest):
    geometry = request.geometry.dict()

    try:
        result = calculate_ndvi(
            geometry=geometry,
        )
        statistics = read_ndvi_statistics(result.raster_path)
    except OpenEoConnectionError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error
    except NoValidAcquisitionError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except OpenEoProcessingError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error
    except RasterStatisticsError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error

    return {
        "success": True,
        "acquisitionDate": result.acquisition_date.isoformat(),
        "cloudCoverPercent": result.cloud_cover_percent,
        "ndvi": {
            "min": statistics.ndvi_min,
            "max": statistics.ndvi_max,
            "mean": statistics.ndvi_mean,
        },
        "raster": {
            "filename": result.raster_path.name,
            "validPixels": statistics.valid_pixels,
            "totalPixels": statistics.total_pixels,
            "width": statistics.width,
            "height": statistics.height,
            "resolution": [statistics.resolution_x, statistics.resolution_y],
            "crs": statistics.crs,
        },
    }
