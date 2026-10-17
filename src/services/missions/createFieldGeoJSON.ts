import { missionAreaToGeoJSON } from '../arcgis/missionAreaToGeoJSON';
import type { MissionArea } from '../../types/MissionArea';
import type {
  FieldGeoJSON,
  FieldGeoJSONFeature,
  FieldGeoJSONProperties,
} from '../../types/FieldGeoJSON';

function createProperties(missionArea: MissionArea): FieldGeoJSONProperties {
  return {
    missionAreaId: missionArea.id,
    sigpacReference: missionArea.sigpacReference,
    ...(missionArea.use !== null ? { use: missionArea.use } : {}),
    ...(missionArea.useDescription !== null
      ? { useDescription: missionArea.useDescription }
      : {}),
    ...(missionArea.surface !== null ? { surfaceHa: missionArea.surface } : {}),
  };
}

async function createFieldFeature(missionArea: MissionArea): Promise<FieldGeoJSONFeature> {
  return {
    type: 'Feature',
    id: missionArea.id,
    properties: createProperties(missionArea),
    geometry: await missionAreaToGeoJSON(missionArea),
  };
}

export async function createFieldGeoJSON(missionAreas: MissionArea[]): Promise<FieldGeoJSON> {
  return {
    type: 'FeatureCollection',
    features: await Promise.all(missionAreas.map(createFieldFeature)),
  };
}
