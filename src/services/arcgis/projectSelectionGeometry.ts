import SpatialReference from '@arcgis/core/geometry/SpatialReference';
import * as projectOperator from '@arcgis/core/geometry/operators/projectOperator';
import type { GeometryUnion } from '@arcgis/core/geometry/types';

import type { BoundingBox } from '../sigpac/types';

const sigpacSpatialReference = new SpatialReference({ wkid: 4258 });

export interface ProjectSelectionGeometryResult {
  geometry: GeometryUnion;
  extent: NonNullable<GeometryUnion['extent']>;
  bbox: BoundingBox;
}

function isValidLongitude(value: number): boolean {
  return value >= -180 && value <= 180;
}

function isValidLatitude(value: number): boolean {
  return value >= -90 && value <= 90;
}

export async function projectSelectionGeometry(
  geometry: GeometryUnion,
): Promise<ProjectSelectionGeometryResult> {
  if (!projectOperator.isLoaded()) {
    await projectOperator.load();
  }

  const projectedGeometry = projectOperator.execute(geometry, sigpacSpatialReference);

  if (!projectedGeometry) {
    throw new Error('No se ha podido proyectar la geometria de seleccion.');
  }

  const extent = projectedGeometry.extent;

  if (!extent) {
    throw new Error('La geometria seleccionada no tiene extent.');
  }

  const bbox = {
    minLongitude: extent.xmin,
    minLatitude: extent.ymin,
    maxLongitude: extent.xmax,
    maxLatitude: extent.ymax,
  };

  if (
    !isValidLongitude(bbox.minLongitude) ||
    !isValidLongitude(bbox.maxLongitude) ||
    !isValidLatitude(bbox.minLatitude) ||
    !isValidLatitude(bbox.maxLatitude)
  ) {
    throw new Error('El bbox proyectado no contiene coordenadas geograficas validas.');
  }

  return {
    geometry: projectedGeometry,
    extent,
    bbox,
  };
}
