export interface MissionGeometryExport {
  type: 'Polygon';
  coordinates: number[][][];
}

export interface MissionSigpacExport {
  reference: string;
  province?: number;
  municipality?: number;
  aggregate?: number;
  zone?: number;
  polygon?: number;
  parcel?: number;
  recinto?: number;
  use?: string;
  useDescription?: string;
  surfaceHa?: number;
  slopePercent?: number;
  altitudeM?: number;
  irrigationCoefficient?: number;
  admissibility?: number;
  incidents?: string;
  region?: string;
}

export type MissionNdviExport =
  | { status: 'idle' | 'loading' }
  | { status: 'error'; error?: string }
  | {
    status: 'success';
    acquisition: {
      date: string;
      cloudCoverPercent: number;
    };
    statistics: {
      mean: number;
      min: number;
      max: number;
      validPixels: number;
      totalPixels: number;
    };
    raster: {
      filename: string;
      url: string;
      resolution: [number, number];
      crs: string | null;
    };
  };

export interface MissionAreaExport {
  id: string;
  sigpac: MissionSigpacExport;
  geometry: MissionGeometryExport;
  ndvi: MissionNdviExport;
}

export interface MissionSpatialMetadata {
  bbox: [number, number, number, number];
  center: {
    longitude: number;
    latitude: number;
  };
  widthM: number;
  heightM: number;
  marginM: number;
  navMapSizeM: number;
}

export interface MissionExport {
  schemaVersion: '1.0';
  id: string;
  exportedAt: string;
  spatial: MissionSpatialMetadata;
  areas: MissionAreaExport[];
}
