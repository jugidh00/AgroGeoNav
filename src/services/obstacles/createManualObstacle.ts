import Polygon from '@arcgis/core/geometry/Polygon';
import SpatialReference from '@arcgis/core/geometry/SpatialReference';
import * as projectOperator from '@arcgis/core/geometry/operators/projectOperator';

import type { ManualObstacle } from '../../types/ManualObstacle';

const WGS84 = new SpatialReference({ wkid: 4326 });
const EARTH_RADIUS_M = 6_371_008.8;

export type ManualObstacleValidationError =
  | 'obstacles.errors.empty'
  | 'obstacles.errors.degenerate'
  | 'obstacles.errors.selfIntersecting';

export class ManualObstacleError extends Error {
  constructor(readonly key: ManualObstacleValidationError) {
    super(key);
  }
}

type Coordinate = [number, number];

function createObstacleId(): string {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  return `obstacle-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function sameCoordinate([firstX, firstY]: Coordinate, [secondX, secondY]: Coordinate) {
  return firstX === secondX && firstY === secondY;
}

function orientation(first: Coordinate, second: Coordinate, third: Coordinate): number {
  return (second[0] - first[0]) * (third[1] - first[1]) - (second[1] - first[1]) * (third[0] - first[0]);
}

function onSegment(first: Coordinate, second: Coordinate, point: Coordinate): boolean {
  return Math.min(first[0], second[0]) <= point[0]
    && point[0] <= Math.max(first[0], second[0])
    && Math.min(first[1], second[1]) <= point[1]
    && point[1] <= Math.max(first[1], second[1]);
}

function segmentsIntersect(first: Coordinate, second: Coordinate, third: Coordinate, fourth: Coordinate): boolean {
  const firstOrientation = orientation(first, second, third);
  const secondOrientation = orientation(first, second, fourth);
  const thirdOrientation = orientation(third, fourth, first);
  const fourthOrientation = orientation(third, fourth, second);

  if (firstOrientation === 0 && onSegment(first, second, third)) return true;
  if (secondOrientation === 0 && onSegment(first, second, fourth)) return true;
  if (thirdOrientation === 0 && onSegment(third, fourth, first)) return true;
  if (fourthOrientation === 0 && onSegment(third, fourth, second)) return true;

  return (firstOrientation > 0) !== (secondOrientation > 0)
    && (thirdOrientation > 0) !== (fourthOrientation > 0);
}

function getRing(polygon: Polygon): Coordinate[] {
  if (polygon.rings.length !== 1) {
    throw new ManualObstacleError('obstacles.errors.degenerate');
  }

  const ring = polygon.rings[0]
    .map(([longitude, latitude]) => [longitude, latitude] as Coordinate);

  if (ring.length > 1 && sameCoordinate(ring[0], ring.at(-1)!)) {
    ring.pop();
  }

  if (ring.length < 3 || ring.some(([longitude, latitude]) => !Number.isFinite(longitude) || !Number.isFinite(latitude))) {
    throw new ManualObstacleError('obstacles.errors.empty');
  }

  if (new Set(ring.map(([longitude, latitude]) => `${longitude},${latitude}`)).size < 3) {
    throw new ManualObstacleError('obstacles.errors.degenerate');
  }

  return ring;
}

function hasSelfIntersection(ring: Coordinate[]): boolean {
  for (let firstIndex = 0; firstIndex < ring.length; firstIndex += 1) {
    const firstEndIndex = (firstIndex + 1) % ring.length;

    for (let secondIndex = firstIndex + 1; secondIndex < ring.length; secondIndex += 1) {
      const secondEndIndex = (secondIndex + 1) % ring.length;
      if (firstIndex === secondIndex || firstEndIndex === secondIndex || secondEndIndex === firstIndex) continue;

      if (segmentsIntersect(ring[firstIndex], ring[firstEndIndex], ring[secondIndex], ring[secondEndIndex])) {
        return true;
      }
    }
  }

  return false;
}

export function calculateObstacleAreaM2(ring: Coordinate[]): number {
  const meanLatitudeRadians = ring.reduce((sum, [, latitude]) => sum + latitude, 0) / ring.length * Math.PI / 180;
  const projected = ring.map(([longitude, latitude]) => [
    EARTH_RADIUS_M * longitude * Math.PI / 180 * Math.cos(meanLatitudeRadians),
    EARTH_RADIUS_M * latitude * Math.PI / 180,
  ] as Coordinate);
  let doubledArea = 0;

  for (let index = 0; index < projected.length; index += 1) {
    const [x1, y1] = projected[index];
    const [x2, y2] = projected[(index + 1) % projected.length];
    doubledArea += x1 * y2 - x2 * y1;
  }

  return Math.abs(doubledArea) / 2;
}

export async function createManualObstacle(geometry: Polygon): Promise<ManualObstacle> {
  if (!geometry || geometry.type !== 'polygon' || geometry.rings.length === 0) {
    throw new ManualObstacleError('obstacles.errors.empty');
  }

  if (!projectOperator.isLoaded()) {
    await projectOperator.load();
  }

  const projected = projectOperator.execute(geometry, WGS84);
  if (!projected || projected.type !== 'polygon') {
    throw new ManualObstacleError('obstacles.errors.empty');
  }

  const wgs84Geometry = projected as Polygon;
  const ring = getRing(wgs84Geometry);
  if (hasSelfIntersection(ring)) {
    throw new ManualObstacleError('obstacles.errors.selfIntersecting');
  }

  const areaM2 = calculateObstacleAreaM2(ring);
  if (!Number.isFinite(areaM2) || areaM2 <= 0) {
    throw new ManualObstacleError('obstacles.errors.degenerate');
  }

  return {
    id: createObstacleId(),
    geometry: wgs84Geometry.clone(),
    areaM2,
  };
}
