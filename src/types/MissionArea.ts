import type Polygon from '@arcgis/core/geometry/Polygon';

import type {
  NdviRasterMetadata,
  NdviStatistics,
} from '../services/ndvi/ndviApi';

export type MissionAreaNdviStatus = 'idle' | 'loading' | 'success' | 'error';

export interface MissionAreaNdvi {
  status: MissionAreaNdviStatus;
  acquisitionDate?: string;
  cloudCoverPercent?: number;
  stats?: NdviStatistics;
  raster?: NdviRasterMetadata;
  error?: string;
}

export interface MissionArea {
  id: string;
  sigpacReference: string;
  geometry: Polygon;
  use: string | null;
  useDescription: string | null;
  surface: number | null;
  slope: number | null;
  altitude: number | null;
  province: number | null;
  municipality: number | null;
  aggregate: number | null;
  zone: number | null;
  polygon: number | null;
  parcel: number | null;
  recinto: number | null;
  irrigationCoefficient: number | null;
  admissibility: number | null;
  incidents: string | null;
  region: string | null;
  ndvi: MissionAreaNdvi;
}
