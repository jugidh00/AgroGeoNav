import Polygon from '@arcgis/core/geometry/Polygon';
import { describe, expect, it } from 'vitest';

import {
  calculateObstacleAreaM2,
  createManualObstacle,
} from './createManualObstacle';

function polygon(ring: number[][]) {
  return new Polygon({
    spatialReference: { wkid: 4326 },
    rings: [ring],
  });
}

describe('createManualObstacle', () => {
  it('creates a WGS84 obstacle with a stable id and metric area', async () => {
    const obstacle = await createManualObstacle(polygon([
      [-5.58, 42.60], [-5.579, 42.60], [-5.579, 42.601], [-5.58, 42.601], [-5.58, 42.60],
    ]));

    expect(obstacle.id).toMatch(/^(?:[\da-f-]{36}|obstacle-)/i);
    expect(obstacle.geometry.spatialReference.wkid).toBe(4326);
    expect(obstacle.areaM2).toBeGreaterThan(0);
  });

  it('rejects degenerate and self-intersecting polygons', async () => {
    await expect(createManualObstacle(polygon([
      [-5.58, 42.60], [-5.58, 42.60], [-5.58, 42.60], [-5.58, 42.60],
    ]))).rejects.toMatchObject({ key: 'obstacles.errors.degenerate' });

    await expect(createManualObstacle(polygon([
      [-5.58, 42.60], [-5.579, 42.601], [-5.58, 42.601], [-5.579, 42.60], [-5.58, 42.60],
    ]))).rejects.toMatchObject({ key: 'obstacles.errors.selfIntersecting' });
  });

  it('calculates local metric area without mutating coordinates', () => {
    const ring: [number, number][] = [[-5.58, 42.60], [-5.579, 42.60], [-5.579, 42.601], [-5.58, 42.601]];
    expect(calculateObstacleAreaM2(ring)).toBeGreaterThan(8_000);
    expect(ring).toHaveLength(4);
  });
});
