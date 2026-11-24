import { describe, expect, it } from 'vitest';

import { AccessRouteApiError, parseAccessRoute } from './accessRouteApi';

const response = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: { kind: 'network-route' }, geometry: { type: 'LineString', coordinates: [[-5, 42], [-4.999, 42.001]] } },
    { type: 'Feature', properties: { kind: 'interior-reference' }, geometry: { type: 'Point', coordinates: [-4.9995, 42.0005] } },
    { type: 'Feature', properties: { kind: 'proposed-entry' }, geometry: { type: 'Point', coordinates: [-4.999, 42.001] } },
    { type: 'Feature', properties: { kind: 'network-endpoint' }, geometry: { type: 'Point', coordinates: [-4.9991, 42.001] } },
  ],
  routeDistanceM: 123,
  remainingSeparationM: 8,
  startSnapM: 2,
  endpointSnapM: 3,
  requestedEntry: null,
  candidatesBlockedByObstacles: 0,
  remainingSeparationBlockedByObstacles: false,
  separationsBlockedByObstacles: 0,
  routesConsidered: 1,
  alternativesReturned: 0,
  alternativesBlockedByObstacles: 0,
  alternativesAccepted: 0,
  source: 'local-osm-graph',
  sourceDetails: { blockedEdges: 2 },
};

describe('parseAccessRoute', () => {
  it('keeps the distinct reference, network and entry points', () => {
    const route = parseAccessRoute(response);
    expect(route.proposedEntry).toEqual([-4.999, 42.001]);
    expect(route.networkEndpoint).toEqual([-4.9991, 42.001]);
    expect(route.remainingSeparationM).toBe(8);
    expect(route.source).toBe('local-osm-graph');
  });

  it('rejects a response without a network route', () => {
    expect(() => parseAccessRoute({ ...response, features: response.features.slice(1) })).toThrow(AccessRouteApiError);
  });

  it('accepts a response from the access service before alternative diagnostics existed', () => {
    const { routesConsidered, alternativesReturned, alternativesBlockedByObstacles, alternativesAccepted } = parseAccessRoute({
      ...response,
      routesConsidered: undefined,
      alternativesReturned: undefined,
      alternativesBlockedByObstacles: undefined,
      alternativesAccepted: undefined,
    });
    expect({ routesConsidered, alternativesReturned, alternativesBlockedByObstacles, alternativesAccepted }).toEqual({
      routesConsidered: 0,
      alternativesReturned: 0,
      alternativesBlockedByObstacles: 0,
      alternativesAccepted: 0,
    });
  });
});
