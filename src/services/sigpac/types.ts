export interface BoundingBox {
  minLongitude: number;
  minLatitude: number;
  maxLongitude: number;
  maxLatitude: number;
}

export interface SigpacPolygonGeometry {
  type: 'Polygon';
  coordinates: number[][][];
}

export interface SigpacMultiPolygonGeometry {
  type: 'MultiPolygon';
  coordinates: number[][][][];
}

export type SigpacGeometry =
  | SigpacPolygonGeometry
  | SigpacMultiPolygonGeometry;

export interface SigpacRecintoProperties {
  dn_pk?: number;
  provincia?: number;
  municipio?: number;
  agregado?: number;
  zona?: number;
  poligono?: number;
  parcela?: number;
  recinto?: number;
  pendiente_media?: number | null;
  altitud?: number | null;

  superficie?: number | null;
  coef_regadio?: number | null;
  admisibilidad?: number | null;
  incidencias?: string | null;
  uso_sigpac?: string | null;
  uso_descripcion?: string | null;
  region?: number | string | null;
  referencia_sigpac?: string | null;
}

export interface SigpacRecintoFeature {
  type: 'Feature';
  id: string | number;
  properties: SigpacRecintoProperties;
  geometry: SigpacGeometry | null;
}

export interface SigpacFeatureCollection {
  type: 'FeatureCollection';
  features: SigpacRecintoFeature[];
  numberMatched?: number;
  numberReturned?: number;
  links?: Array<{
    rel?: string;
    href?: string;
    type?: string;
    title?: string;
  }>;
  timeStamp?: string;
}

export interface FetchSigpacRecintosResult {
  features: SigpacRecintoFeature[];
  numberMatched: number | null;
  numberReturned: number | null;
  hasMore: boolean;
}

export interface SigpacParcelReference {
  provincia: number;
  municipio: number;
  agregado: number;
  zona: number;
  poligono: number;
  parcela: number;
}

export interface SigpacRecintoReference extends SigpacParcelReference {
  recinto: number;
}

export interface SigpacRecintoDetails {
  provincia: number;
  municipio: number;
  agregado: number;
  zona: number;
  poligono: number;
  parcela: number;
  recinto: number;
  superficie: number | null;
  pendiente_media: number | null;
  coef_regadio: number | null;
  admisibilidad: number | null;
  incidencias: string | null;
  uso_sigpac: string | null;
  region: number | string | null;
  altitud: number | null;
  srid: number | null;
  wkt: string | null;
}

export interface EnrichedSigpacRecintoFeature extends SigpacRecintoFeature {
  properties: SigpacRecintoProperties;
}
