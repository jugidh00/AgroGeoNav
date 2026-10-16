import type Graphic from '@arcgis/core/Graphic';
import type Polygon from '@arcgis/core/geometry/Polygon';

import type { MissionArea } from '../../types/MissionArea';

function getStringAttribute(
  attributes: Record<string, unknown>,
  name: string,
): string | null {
  const value = attributes[name];

  if (typeof value === 'string') {
    return value.trim() || null;
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }

  return null;
}

function getNumberAttribute(
  attributes: Record<string, unknown>,
  name: string,
): number | null {
  const value = attributes[name];

  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function createMissionAreaFromSigpacFeature(
  feature: Graphic,
): MissionArea | null {
  if (!feature.geometry || feature.geometry.type !== 'polygon') {
    return null;
  }

  const attributes = feature.attributes as Record<string, unknown>;
  const sigpacReference = getStringAttribute(attributes, 'referencia_sigpac');

  if (!sigpacReference) {
    return null;
  }

  return {
    id: sigpacReference,
    sigpacReference,
    geometry: feature.geometry.clone() as Polygon,
    use: getStringAttribute(attributes, 'uso_sigpac'),
    useDescription: getStringAttribute(attributes, 'uso_descripcion'),
    surface: getNumberAttribute(attributes, 'superficie'),
    slope: getNumberAttribute(attributes, 'pendiente_media'),
    altitude: getNumberAttribute(attributes, 'altitud'),
    province: getNumberAttribute(attributes, 'provincia'),
    municipality: getNumberAttribute(attributes, 'municipio'),
    aggregate: getNumberAttribute(attributes, 'agregado'),
    zone: getNumberAttribute(attributes, 'zona'),
    polygon: getNumberAttribute(attributes, 'poligono'),
    parcel: getNumberAttribute(attributes, 'parcela'),
    recinto: getNumberAttribute(attributes, 'recinto'),
    irrigationCoefficient: getNumberAttribute(attributes, 'coef_regadio'),
    admissibility: getNumberAttribute(attributes, 'admisibilidad'),
    incidents: getStringAttribute(attributes, 'incidencias'),
    region: getStringAttribute(attributes, 'region'),
    ndvi: {
      status: 'idle',
    },
  };
}
