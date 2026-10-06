from datetime import date
from typing import Any, Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, validator

from ndvi_service import (
    OpenEoConnectionError,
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
    allow_origins=[
        "http://localhost:5173"
    ],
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
    startDate: date
    endDate: date

    @validator("endDate")
    def validate_date_range(cls, end_date: date, values: dict[str, Any]) -> date:
        start_date = values.get("startDate")

        if start_date and start_date > end_date:
            raise ValueError("startDate debe ser anterior o igual a endDate")

        return end_date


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
        raster_path = calculate_ndvi(
            geometry=geometry,
            start_date=request.startDate,
            end_date=request.endDate,
        )
        statistics = read_ndvi_statistics(raster_path)
    except OpenEoConnectionError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error
    except OpenEoProcessingError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error
    except RasterStatisticsError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error

    return {
        "success": True,
        "period": {
            "start": request.startDate.isoformat(),
            "end": request.endDate.isoformat(),
        },
        "ndvi": {
            "min": statistics.ndvi_min,
            "max": statistics.ndvi_max,
            "mean": statistics.ndvi_mean,
            "median": statistics.ndvi_median,
        },
        "raster": {
            "filename": raster_path.name,
            "validPixels": statistics.valid_pixels,
            "totalPixels": statistics.total_pixels,
            "width": statistics.width,
            "height": statistics.height,
            "resolution": [statistics.resolution_x, statistics.resolution_y],
            "crs": statistics.crs,
        },
    }
