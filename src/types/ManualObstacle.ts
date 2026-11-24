import type Polygon from '@arcgis/core/geometry/Polygon';

export interface ManualObstacle {
  id: string;
  geometry: Polygon;
  areaM2: number;
}
