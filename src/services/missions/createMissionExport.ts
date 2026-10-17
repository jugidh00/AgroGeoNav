import { missionAreaToGeoJSON } from '../arcgis/missionAreaToGeoJSON';
import { calculateMissionSpatialMetadata } from './calculateMissionSpatialMetadata';
import type { MissionArea } from '../../types/MissionArea';
import type {
  MissionAreaExport,
  MissionExport,
  MissionNdviExport,
  MissionSigpacExport,
} from '../../types/MissionExport';

function addWhenPresent<T extends object, K extends string, V>(
  target: T,
  key: K,
  value: V | null,
): asserts target is T & Record<K, V> {
  if (value !== null) {
    Object.assign(target, { [key]: value });
  }
}

function createSigpacExport(missionArea: MissionArea): MissionSigpacExport {
  const sigpac: MissionSigpacExport = {
    reference: missionArea.sigpacReference,
  };

  addWhenPresent(sigpac, 'province', missionArea.province);
  addWhenPresent(sigpac, 'municipality', missionArea.municipality);
  addWhenPresent(sigpac, 'aggregate', missionArea.aggregate);
  addWhenPresent(sigpac, 'zone', missionArea.zone);
  addWhenPresent(sigpac, 'polygon', missionArea.polygon);
  addWhenPresent(sigpac, 'parcel', missionArea.parcel);
  addWhenPresent(sigpac, 'recinto', missionArea.recinto);
  addWhenPresent(sigpac, 'use', missionArea.use);
  addWhenPresent(sigpac, 'useDescription', missionArea.useDescription);
  addWhenPresent(sigpac, 'surfaceHa', missionArea.surface);
  addWhenPresent(sigpac, 'slopePercent', missionArea.slope);
  addWhenPresent(sigpac, 'altitudeM', missionArea.altitude);
  addWhenPresent(sigpac, 'irrigationCoefficient', missionArea.irrigationCoefficient);
  addWhenPresent(sigpac, 'admissibility', missionArea.admissibility);
  addWhenPresent(sigpac, 'incidents', missionArea.incidents);
  addWhenPresent(sigpac, 'region', missionArea.region);

  return sigpac;
}

function createNdviExport(missionArea: MissionArea): MissionNdviExport {
  const { ndvi } = missionArea;

  if (ndvi.status === 'idle' || ndvi.status === 'loading') {
    return { status: ndvi.status };
  }

  if (ndvi.status === 'error') {
    return ndvi.error ? { status: 'error', error: ndvi.error } : { status: 'error' };
  }

  if (!ndvi.acquisitionDate || ndvi.cloudCoverPercent === undefined || !ndvi.stats || !ndvi.raster) {
    throw new Error(`Faltan datos NDVI para exportar MissionArea ${missionArea.id}.`);
  }

  return {
    status: 'success',
    acquisition: {
      date: ndvi.acquisitionDate,
      cloudCoverPercent: ndvi.cloudCoverPercent,
    },
    statistics: {
      mean: ndvi.stats.mean,
      min: ndvi.stats.min,
      max: ndvi.stats.max,
      validPixels: ndvi.raster.validPixels,
      totalPixels: ndvi.raster.totalPixels,
    },
    raster: {
      filename: ndvi.raster.filename,
      url: `/rasters/${ndvi.raster.filename}`,
      resolution: ndvi.raster.resolution,
      crs: ndvi.raster.crs,
    },
  };
}

async function createMissionAreaExport(missionArea: MissionArea): Promise<MissionAreaExport> {
  return {
    id: missionArea.id,
    sigpac: createSigpacExport(missionArea),
    geometry: await missionAreaToGeoJSON(missionArea),
    ndvi: createNdviExport(missionArea),
  };
}

export async function createMissionExport(missionAreas: MissionArea[]): Promise<MissionExport> {
  const areas = await Promise.all(missionAreas.map(createMissionAreaExport));

  return {
    schemaVersion: '1.0',
    id: crypto.randomUUID(),
    exportedAt: new Date().toISOString(),
    spatial: await calculateMissionSpatialMetadata(areas.map((area) => area.geometry)),
    areas,
  };
}
