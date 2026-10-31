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
};

describe('parseAccessRoute', () => {
  it('keeps the distinct reference, network and entry points', () => {
    const route = parseAccessRoute(response);
    expect(route.proposedEntry).toEqual([-4.999, 42.001]);
    expect(route.networkEndpoint).toEqual([-4.9991, 42.001]);
    expect(route.remainingSeparationM).toBe(8);
  });

  it('rejects a response without a network route', () => {
    expect(() => parseAccessRoute({ ...response, features: response.features.slice(1) })).toThrow(AccessRouteApiError);
  });
});
