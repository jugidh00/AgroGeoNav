import SpatialReference from '@arcgis/core/geometry/SpatialReference';
import type Polygon from '@arcgis/core/geometry/Polygon';
import * as projectOperator from '@arcgis/core/geometry/operators/projectOperator';

import type { MissionArea } from '../../types/MissionArea';

export interface GeoJSONPolygon {
  type: 'Polygon';
  coordinates: number[][][];
}

function isWgs84(spatialReference: SpatialReference | null | undefined): boolean {
  return spatialReference?.wkid === 4326 || spatialReference?.latestWkid === 4326;
}

export async function missionAreaToGeoJSON(
  missionArea: MissionArea,
): Promise<GeoJSONPolygon> {
  let geometry = missionArea.geometry;

  if (!isWgs84(geometry.spatialReference)) {
    if (!geometry.spatialReference?.isWebMercator) {
      throw new Error(
        `La geometria de MissionArea debe estar en WGS84 o Web Mercator; se recibio WKID ${geometry.spatialReference?.wkid ?? 'desconocido'}.`,
      );
    }

    if (!projectOperator.isLoaded()) {
      await projectOperator.load();
    }

    const projectedGeometry = projectOperator.execute(
      geometry,
      SpatialReference.WGS84,
    );

    if (!projectedGeometry || projectedGeometry.type !== 'polygon') {
      throw new Error('No se ha podido proyectar la geometria de MissionArea a WGS84.');
    }

    geometry = projectedGeometry as Polygon;
  }

  return {
    type: 'Polygon',
    coordinates: geometry.rings.map((ring) =>
      ring.map(([longitude, latitude]) => [longitude, latitude]),
    ),
  };
}
