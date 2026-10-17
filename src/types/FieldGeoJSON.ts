import type { GeoJSONPolygon } from '../services/arcgis/missionAreaToGeoJSON';

export interface FieldGeoJSONProperties {
  missionAreaId: string;
  sigpacReference: string;
  use?: string;
  useDescription?: string;
  surfaceHa?: number;
}

export interface FieldGeoJSONFeature {
  type: 'Feature';
  id: string;
  properties: FieldGeoJSONProperties;
  geometry: GeoJSONPolygon;
}

export interface FieldGeoJSON {
  type: 'FeatureCollection';
  features: FieldGeoJSONFeature[];
}
