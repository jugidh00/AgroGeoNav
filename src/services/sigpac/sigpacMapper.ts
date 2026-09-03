import Graphic from '@arcgis/core/Graphic';
import SpatialReference from '@arcgis/core/geometry/SpatialReference';
import { fromJSON as geometryFromJSON } from '@arcgis/core/geometry/support/jsonUtils';

import { createSigpacReference } from './sigpacKeys';
import type { SigpacRecintoFeature } from './types';

const sigpacFeatureSpatialReference = SpatialReference.WGS84;

function toArcgisPolygonGeometry(feature: SigpacRecintoFeature) {
  if (!feature.geometry) {
    return null;
  }

  if (feature.geometry.type === 'Polygon') {
    return {
      type: 'polygon' as const,
      rings: feature.geometry.coordinates,
      spatialReference: sigpacFeatureSpatialReference.toJSON(),
    };
  }

  if (feature.geometry.type === 'MultiPolygon') {
    return {
      type: 'polygon' as const,
      rings: feature.geometry.coordinates.flat(),
      spatialReference: sigpacFeatureSpatialReference.toJSON(),
    };
  }

  return null;
}

function getObjectId(feature: SigpacRecintoFeature, index: number): number {
  if (typeof feature.id === 'number' && Number.isFinite(feature.id)) {
    return feature.id;
  }

  if (typeof feature.properties.dn_pk === 'number' && Number.isFinite(feature.properties.dn_pk)) {
    return feature.properties.dn_pk;
  }

  return index + 1;
}

function toGraphicAttributes(feature: SigpacRecintoFeature, index: number) {
  const properties = feature.properties;

  return {
    objectId: getObjectId(feature, index),
    featureId: String(feature.id),
    dn_pk: properties.dn_pk ?? null,
    provincia: properties.provincia ?? null,
    municipio: properties.municipio ?? null,
    agregado: properties.agregado ?? null,
    zona: properties.zona ?? null,
    poligono: properties.poligono ?? null,
    parcela: properties.parcela ?? null,
    recinto: properties.recinto ?? null,
    pendiente_media: properties.pendiente_media ?? null,
    altitud: properties.altitud ?? null,
    superficie: properties.superficie ?? null,
    coef_regadio: properties.coef_regadio ?? null,
    admisibilidad: properties.admisibilidad ?? null,
    incidencias: properties.incidencias ?? null,
    uso_sigpac: properties.uso_sigpac ?? null,
    uso_descripcion: properties.uso_descripcion ?? null,
    region: properties.region != null ? String(properties.region) : null,
    referencia_sigpac: properties.referencia_sigpac ?? createSigpacReference(properties),
  };
}

export function createSigpacGraphic(
  feature: SigpacRecintoFeature,
  index: number,
): Graphic | null {
  const arcgisGeometryJson = toArcgisPolygonGeometry(feature);

  if (!arcgisGeometryJson) {
    return null;
  }

  const geometry = geometryFromJSON(arcgisGeometryJson);

  if (!geometry) {
    return null;
  }

  return new Graphic({
    geometry,
    attributes: toGraphicAttributes(feature, index),
  });
}

export function createSigpacGraphics(
  features: SigpacRecintoFeature[],
): Graphic[] {
  return features
    .map((feature, index) => createSigpacGraphic(feature, index))
    .filter((graphic): graphic is Graphic => graphic !== null);
}
