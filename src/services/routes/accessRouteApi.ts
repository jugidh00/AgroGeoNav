import type Point from '@arcgis/core/geometry/Point';
import SpatialReference from '@arcgis/core/geometry/SpatialReference';
import * as projectOperator from '@arcgis/core/geometry/operators/projectOperator';

import type { GeoJSONPolygon } from '../arcgis/missionAreaToGeoJSON';
import type { ManualObstacle } from '../../types/ManualObstacle';
import type { Wgs84Position } from './parseGeoZigZagRouteGeoJSON';

const ACCESS_ROUTING_BASE_URL = import.meta.env.VITE_ACCESS_ROUTING_BASE_URL ?? 'http://127.0.0.1:8001';

export interface AccessPosition {
  latitude: number;
  longitude: number;
}

export interface AccessRoute {
  coordinates: [number, number][];
  interiorReference: [number, number];
  proposedEntry: [number, number];
  networkEndpoint: [number, number];
  routeDistanceM: number;
  remainingSeparationM: number;
  startSnapM: number;
  endpointSnapM: number;
  requestedEntry: [number, number] | null;
  candidatesBlockedByObstacles: number;
  remainingSeparationBlockedByObstacles: boolean;
  separationsBlockedByObstacles: number;
  routesConsidered: number;
  alternativesReturned: number;
  alternativesBlockedByObstacles: number;
  alternativesAccepted: number;
  source: string;
  sourceDetails: Record<string, unknown> | null;
}

export class AccessRouteApiError extends Error {
  constructor(message: string, readonly status?: number, readonly code?: string) {
    super(message);
  }
}

export interface CoverageConnection { coordinates: Wgs84Position[]; distanceM: number; }

function parsePosition(value: unknown, label: string): [number, number] {
  if (!Array.isArray(value) || value.length !== 2 || !value.every((coordinate) => typeof coordinate === 'number' && Number.isFinite(coordinate))) {
    throw new AccessRouteApiError(`Invalid ${label} position.`);
  }
  return [value[0], value[1]];
}

function parsePointFeature(features: unknown[], kind: string): [number, number] {
  const feature = features.find((value) => {
    if (!value || typeof value !== 'object') return false;
    const candidate = value as { properties?: { kind?: unknown } };
    return candidate.properties?.kind === kind;
  }) as { geometry?: { type?: unknown; coordinates?: unknown } } | undefined;
  if (!feature || feature.geometry?.type !== 'Point') {
    throw new AccessRouteApiError(`Missing ${kind} point.`);
  }
  return parsePosition(feature.geometry.coordinates, kind);
}

export function parseAccessRoute(value: unknown): AccessRoute {
  if (!value || typeof value !== 'object') throw new AccessRouteApiError('Invalid access route response.');
  const response = value as Record<string, unknown>;
  const features = response.features;
  if (!Array.isArray(features)) throw new AccessRouteApiError('Access route response has no features.');
  const route = features.find((feature) => {
    const candidate = feature as { properties?: { kind?: unknown }; geometry?: { type?: unknown; coordinates?: unknown } };
    return candidate?.properties?.kind === 'network-route';
  }) as { geometry?: { type?: unknown; coordinates?: unknown } } | undefined;
  if (!route || route.geometry?.type !== 'LineString' || !Array.isArray(route.geometry.coordinates)) {
    throw new AccessRouteApiError('Access route response has no network route.');
  }
  const numeric = (name: string): number => {
    const value = response[name];
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new AccessRouteApiError(`Invalid ${name}.`);
    return value;
  };
  const optionalNumeric = (name: string): number => response[name] === undefined ? 0 : numeric(name);
  const boolean = (name: string): boolean => {
    if (typeof response[name] !== 'boolean') throw new AccessRouteApiError(`Invalid ${name}.`);
    return response[name] as boolean;
  };
  return {
    coordinates: route.geometry.coordinates.map((position, index) => parsePosition(position, `route coordinate ${index}`)),
    interiorReference: parsePointFeature(features, 'interior-reference'),
    proposedEntry: parsePointFeature(features, 'proposed-entry'),
    networkEndpoint: parsePointFeature(features, 'network-endpoint'),
    routeDistanceM: numeric('routeDistanceM'),
    remainingSeparationM: numeric('remainingSeparationM'),
    startSnapM: numeric('startSnapM'),
    endpointSnapM: numeric('endpointSnapM'),
    requestedEntry: response.requestedEntry === null ? null : parsePosition(
      (response.requestedEntry as { coordinates?: unknown } | undefined)?.coordinates,
      'requested entry',
    ),
    candidatesBlockedByObstacles: numeric('candidatesBlockedByObstacles'),
    remainingSeparationBlockedByObstacles: boolean('remainingSeparationBlockedByObstacles'),
    separationsBlockedByObstacles: numeric('separationsBlockedByObstacles'),
    routesConsidered: optionalNumeric('routesConsidered'),
    alternativesReturned: optionalNumeric('alternativesReturned'),
    alternativesBlockedByObstacles: optionalNumeric('alternativesBlockedByObstacles'),
    alternativesAccepted: optionalNumeric('alternativesAccepted'),
    source: typeof response.source === 'string' ? response.source : 'osrm-live',
    sourceDetails: response.sourceDetails && typeof response.sourceDetails === 'object'
      ? response.sourceDetails as Record<string, unknown>
      : null,
  };
}

function obstacleToGeoJSON(obstacle: ManualObstacle): GeoJSONPolygon {
  return {
    type: 'Polygon',
    coordinates: obstacle.geometry.rings.map((ring) => ring.map(([longitude, latitude]) => [longitude, latitude])),
  };
}

export async function pointToAccessPosition(point: Point): Promise<AccessPosition> {
  let wgs84Point = point;
  if (point.spatialReference?.wkid !== 4326 && point.spatialReference?.latestWkid !== 4326) {
    if (!projectOperator.isLoaded()) await projectOperator.load();
    const projected = projectOperator.execute(point, SpatialReference.WGS84);
    if (!projected || projected.type !== 'point') throw new AccessRouteApiError('The access point cannot be projected to WGS84.');
    wgs84Point = projected as Point;
  }
  if (!Number.isFinite(wgs84Point.latitude) || !Number.isFinite(wgs84Point.longitude)) {
    throw new AccessRouteApiError('The access point has invalid coordinates.');
  }
  return { latitude: wgs84Point.latitude!, longitude: wgs84Point.longitude! };
}

export async function calculateAccessRoute(
  start: AccessPosition,
  destination: GeoJSONPolygon,
  requestedEntry: AccessPosition | null,
  obstacles: ManualObstacle[],
  signal?: AbortSignal,
): Promise<AccessRoute> {
  const response = await fetch(`${ACCESS_ROUTING_BASE_URL}/access-route`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ start, destination, requestedEntry, obstacles: obstacles.map(obstacleToGeoJSON) }),
    signal,
  });
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new AccessRouteApiError('The access routing service returned invalid JSON.');
  }
  if (!response.ok) {
    const detail = payload && typeof payload === 'object' ? (payload as { detail?: unknown }).detail : undefined;
    const message = detail && typeof detail === 'object' && typeof (detail as { message?: unknown }).message === 'string'
      ? (detail as { message: string }).message
      : typeof detail === 'string' ? detail : `Access routing service returned HTTP ${response.status}.`;
    const code = detail && typeof detail === 'object' && typeof (detail as { code?: unknown }).code === 'string'
      ? (detail as { code: string }).code : undefined;
    throw new AccessRouteApiError(message, response.status, code);
  }
  return parseAccessRoute(payload);
}

export async function calculateCoverageConnection(
  destination: GeoJSONPolygon,
  coverageSource: GeoJSONPolygon,
  entry: Wgs84Position,
  firstWaypoint: Wgs84Position,
  destinationId?: string,
  coverageMissionAreaId?: string,
  signal?: AbortSignal,
): Promise<CoverageConnection> {
  const response = await fetch(`${ACCESS_ROUTING_BASE_URL}/coverage-connection`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ destination, coverageSource, entry: { longitude: entry[0], latitude: entry[1] }, firstWaypoint: { longitude: firstWaypoint[0], latitude: firstWaypoint[1] }, destinationId, coverageMissionAreaId }), signal,
  });
  const payload = await response.json().catch(() => undefined) as Record<string, unknown> | undefined;
  if (!response.ok) {
    const detail = payload?.detail as { message?: unknown; code?: unknown } | undefined;
    throw new AccessRouteApiError(typeof detail?.message === 'string' ? detail.message : 'Coverage connection failed.', response.status, typeof detail?.code === 'string' ? detail.code : undefined);
  }
  if (!payload || !Array.isArray(payload.coordinates) || typeof payload.distanceM !== 'number' || !Number.isFinite(payload.distanceM)) throw new AccessRouteApiError('Invalid coverage connection response.');
  return { coordinates: payload.coordinates.map((position, index) => parsePosition(position, `coverage connector ${index}`)), distanceM: payload.distanceM };
}
