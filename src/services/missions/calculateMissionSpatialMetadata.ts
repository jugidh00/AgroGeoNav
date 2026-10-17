import Polyline from '@arcgis/core/geometry/Polyline';
import SpatialReference from '@arcgis/core/geometry/SpatialReference';
import * as geodeticLengthOperator from '@arcgis/core/geometry/operators/geodeticLengthOperator';

import type {
  MissionGeometryExport,
  MissionSpatialMetadata,
} from '../../types/MissionExport';

export const NAVMAP_MARGIN_M = 30;

function createMeasurementLine(start: number[], end: number[]): Polyline {
  return new Polyline({
    paths: [[start, end]],
    spatialReference: SpatialReference.WGS84,
  });
}

export async function calculateMissionSpatialMetadata(
  geometries: MissionGeometryExport[],
): Promise<MissionSpatialMetadata> {
  if (geometries.length === 0) {
    throw new Error('No se puede calcular la extensión espacial de una misión sin áreas.');
  }

  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;

  for (const geometry of geometries) {
    for (const ring of geometry.coordinates) {
      for (const [longitude, latitude] of ring) {
        if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) {
          throw new Error('La geometría de la misión contiene coordenadas no válidas.');
        }

        west = Math.min(west, longitude);
        south = Math.min(south, latitude);
        east = Math.max(east, longitude);
        north = Math.max(north, latitude);
      }
    }
  }

  if (!Number.isFinite(west) || !Number.isFinite(south)) {
    throw new Error('La geometría de la misión no contiene coordenadas.');
  }

  const center = {
    longitude: (west + east) / 2,
    latitude: (south + north) / 2,
  };

  if (!geodeticLengthOperator.isLoaded()) {
    await geodeticLengthOperator.load();
  }

  const widthM = geodeticLengthOperator.execute(
    createMeasurementLine([west, center.latitude], [east, center.latitude]),
    { unit: 'meters' },
  );
  const heightM = geodeticLengthOperator.execute(
    createMeasurementLine([center.longitude, south], [center.longitude, north]),
    { unit: 'meters' },
  );
  const navMapSizeM = Math.ceil(
    (Math.max(widthM, heightM) + (2 * NAVMAP_MARGIN_M)) / 10,
  ) * 10;

  return {
    bbox: [west, south, east, north],
    center,
    widthM,
    heightM,
    marginM: NAVMAP_MARGIN_M,
    navMapSizeM,
  };
}
