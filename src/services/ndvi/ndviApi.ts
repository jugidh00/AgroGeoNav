import type { GeoJSONPolygon } from '../arcgis/missionAreaToGeoJSON';

export const NDVI_API_BASE_URL = (import.meta.env.VITE_NDVI_API_BASE_URL ?? 'http://127.0.0.1:8000').replace(/\/$/, '');
export const NDVI_RASTER_BASE_URL = `${NDVI_API_BASE_URL}/rasters`;

export interface MissionAreaValidationResponse {
  valid: boolean;
  type: string;
  rings: number;
  vertices: number;
}

export interface NdviStatistics {
  min: number;
  max: number;
  mean: number;
}

export interface NdviRasterMetadata {
  filename: string;
  validPixels: number;
  totalPixels: number;
  width: number;
  height: number;
  resolution: [number, number];
  crs: string | null;
}

export interface CalculateNdviResponse {
  success: true;
  acquisitionDate: string;
  cloudCoverPercent: number;
  ndvi: NdviStatistics;
  raster: NdviRasterMetadata;
}

export async function validateMissionArea(
  geometry: GeoJSONPolygon,
): Promise<MissionAreaValidationResponse> {
  const response = await fetch(`${NDVI_API_BASE_URL}/mission-area/validate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ geometry }),
  });

  if (!response.ok) {
    throw new Error(`El servicio NDVI ha respondido con HTTP ${response.status}.`);
  }

  return response.json() as Promise<MissionAreaValidationResponse>;
}

export async function calculateNdvi(
  geometry: GeoJSONPolygon,
): Promise<CalculateNdviResponse> {
  const response = await fetch(`${NDVI_API_BASE_URL}/ndvi`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      geometry,
    }),
  });

  if (!response.ok) {
    throw new Error(`El cálculo NDVI ha respondido con HTTP ${response.status}.`);
  }

  return response.json() as Promise<CalculateNdviResponse>;
}
