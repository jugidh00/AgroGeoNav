import SpatialReference from '@arcgis/core/geometry/SpatialReference';
import * as intersectsOperator from '@arcgis/core/geometry/operators/intersectsOperator';
import * as projectOperator from '@arcgis/core/geometry/operators/projectOperator';
import { fromJSON as geometryFromJSON } from '@arcgis/core/geometry/support/jsonUtils';
import type { GeometryUnion } from '@arcgis/core/geometry/types';

import type { SigpacRecintoFeature } from '../sigpac/types';

const sigpacSpatialReference = SpatialReference.WGS84;

function toArcgisPolygonGeometryJson(feature: SigpacRecintoFeature) {
  if (!feature.geometry) {
    return null;
  }

  if (feature.geometry.type === 'Polygon') {
    return {
      type: 'polygon' as const,
      rings: feature.geometry.coordinates,
      spatialReference: sigpacSpatialReference.toJSON(),
    };
  }

  if (feature.geometry.type === 'MultiPolygon') {
    return {
      type: 'polygon' as const,
      rings: feature.geometry.coordinates.flat(),
      spatialReference: sigpacSpatialReference.toJSON(),
    };
  }

  return null;
}

export async function filterSigpacFeaturesBySelection(
  features: SigpacRecintoFeature[],
  selectionGeometry: GeometryUnion,
): Promise<SigpacRecintoFeature[]> {
  if (!projectOperator.isLoaded()) {
    await projectOperator.load();
  }

  intersectsOperator.accelerateGeometry(selectionGeometry);

  return features.filter((feature) => {
    const arcgisGeometryJson = toArcgisPolygonGeometryJson(feature);

    if (!arcgisGeometryJson) {
      return false;
    }

    const featureGeometry = geometryFromJSON(arcgisGeometryJson);

    if (!featureGeometry) {
      return false;
    }

    const projectedFeatureGeometry = projectOperator.execute(
      featureGeometry,
      selectionGeometry.spatialReference,
    );

    if (!projectedFeatureGeometry) {
      return false;
    }

    return intersectsOperator.execute(selectionGeometry, projectedFeatureGeometry);
  });
}
