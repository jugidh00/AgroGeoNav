import Polygon from '@arcgis/core/geometry/Polygon';
import SpatialReference from '@arcgis/core/geometry/SpatialReference';

import { missionAreaToGeoJSON } from '../arcgis/missionAreaToGeoJSON';
import type { GeoJSONPolygon } from '../arcgis/missionAreaToGeoJSON';
import type { MissionArea, MissionAreaNdvi } from '../../types/MissionArea';

export const MISSION_STORAGE_KEY = 'arcgis-leon:mission:v1';
const MISSION_STORAGE_VERSION = 1;

export interface StoredMissionArea extends Omit<MissionArea, 'geometry'> {
  geometry: GeoJSONPolygon;
}

export interface StoredMission {
  version: typeof MISSION_STORAGE_VERSION;
  areas: StoredMissionArea[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getNullableString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function getNullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function isCoordinates(value: unknown): value is number[][][] {
  return Array.isArray(value) && value.every((ring) =>
    Array.isArray(ring) && ring.every((position) =>
      Array.isArray(position)
      && position.length >= 2
      && position.every((coordinate) => typeof coordinate === 'number' && Number.isFinite(coordinate)),
    ),
  );
}

function isGeoJSONPolygon(value: unknown): value is GeoJSONPolygon {
  return isRecord(value) && value.type === 'Polygon' && isCoordinates(value.coordinates);
}

function isNdviStatistics(value: unknown): boolean {
  return isRecord(value)
    && typeof value.min === 'number'
    && typeof value.max === 'number'
    && typeof value.mean === 'number';
}

function isNdviRasterMetadata(value: unknown): boolean {
  return isRecord(value)
    && typeof value.filename === 'string'
    && typeof value.validPixels === 'number'
    && typeof value.totalPixels === 'number'
    && typeof value.width === 'number'
    && typeof value.height === 'number'
    && Array.isArray(value.resolution)
    && value.resolution.length === 2
    && value.resolution.every((resolution) => typeof resolution === 'number')
    && (typeof value.crs === 'string' || value.crs === null);
}

function isMissionAreaNdvi(value: unknown): value is MissionAreaNdvi {
  if (!isRecord(value)) {
    return false;
  }

  if (value.status === 'idle' || value.status === 'loading') {
    return true;
  }

  if (value.status === 'error') {
    return value.error === undefined || typeof value.error === 'string';
  }

  return value.status === 'success'
    && typeof value.acquisitionDate === 'string'
    && typeof value.cloudCoverPercent === 'number'
    && isNdviStatistics(value.stats)
    && isNdviRasterMetadata(value.raster);
}

function normalizeNdvi(ndvi: MissionAreaNdvi): MissionAreaNdvi {
  return ndvi.status === 'loading' ? { status: 'idle' } : ndvi;
}

function restoreMissionArea(value: unknown): MissionArea | null {
  if (!isRecord(value)
    || typeof value.id !== 'string'
    || typeof value.sigpacReference !== 'string'
    || !isGeoJSONPolygon(value.geometry)
    || !isMissionAreaNdvi(value.ndvi)) {
    return null;
  }

  return {
    id: value.id,
    sigpacReference: value.sigpacReference,
    geometry: new Polygon({
      rings: value.geometry.coordinates,
      spatialReference: SpatialReference.WGS84,
    }),
    use: getNullableString(value.use),
    useDescription: getNullableString(value.useDescription),
    surface: getNullableNumber(value.surface),
    slope: getNullableNumber(value.slope),
    altitude: getNullableNumber(value.altitude),
    province: getNullableNumber(value.province),
    municipality: getNullableNumber(value.municipality),
    aggregate: getNullableNumber(value.aggregate),
    zone: getNullableNumber(value.zone),
    polygon: getNullableNumber(value.polygon),
    parcel: getNullableNumber(value.parcel),
    recinto: getNullableNumber(value.recinto),
    irrigationCoefficient: getNullableNumber(value.irrigationCoefficient),
    admissibility: getNullableNumber(value.admissibility),
    incidents: getNullableString(value.incidents),
    region: getNullableString(value.region),
    ndvi: normalizeNdvi(value.ndvi),
  };
}

export async function createStoredMission(missionAreas: MissionArea[]): Promise<StoredMission> {
  return {
    version: MISSION_STORAGE_VERSION,
    areas: await Promise.all(missionAreas.map(async (missionArea) => {
      const { geometry, ndvi, ...properties } = missionArea;

      return {
        ...properties,
        geometry: await missionAreaToGeoJSON(missionArea),
        ndvi: normalizeNdvi(ndvi),
      };
    })),
  };
}

export function saveStoredMission(mission: StoredMission): void {
  try {
    localStorage.setItem(MISSION_STORAGE_KEY, JSON.stringify(mission));
  } catch (error) {
    console.warn('No se ha podido guardar la misión local.', error);
  }
}

export function clearStoredMission(): void {
  try {
    localStorage.removeItem(MISSION_STORAGE_KEY);
  } catch (error) {
    console.warn('No se ha podido eliminar la misión local.', error);
  }
}

export function loadStoredMissionAreas(): MissionArea[] {
  let rawMission: string | null;

  try {
    rawMission = localStorage.getItem(MISSION_STORAGE_KEY);
  } catch (error) {
    console.warn('No se ha podido leer la misión local.', error);
    return [];
  }

  if (!rawMission) {
    return [];
  }

  try {
    const storedMission: unknown = JSON.parse(rawMission);

    if (!isRecord(storedMission)
      || storedMission.version !== MISSION_STORAGE_VERSION
      || !Array.isArray(storedMission.areas)) {
      throw new Error('El formato no es compatible.');
    }

    const areas: MissionArea[] = [];

    for (const storedArea of storedMission.areas) {
      const area = restoreMissionArea(storedArea);

      if (!area) {
        throw new Error('Contiene áreas no válidas.');
      }

      areas.push(area);
    }

    return areas;
  } catch (error) {
    console.warn('La misión local no es válida y se descartará.', error);
    clearStoredMission();
    return [];
  }
}
