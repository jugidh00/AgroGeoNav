import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';

import { parseGeoZigZagRouteGeoJSON } from './parseGeoZigZagRouteGeoJSON';

function createCompatibleRoute() {
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: 'route', waypoint_count: 2 },
        geometry: { type: 'LineString', coordinates: [[-6.2, 42.3], [-6.21, 42.31]] },
      },
      {
        type: 'Feature',
        properties: { index: 0 },
        geometry: { type: 'Point', coordinates: [-6.2, 42.3] },
      },
      {
        type: 'Feature',
        properties: { index: 1 },
        geometry: { type: 'Point', coordinates: [-6.21, 42.31] },
      },
    ],
  };
}

describe('parseGeoZigZagRouteGeoJSON', () => {
  const realRouteUrl = new URL(
    '../../../routing/outputs/coverage/run-3dcce9f4a10f45098ccac3cbc623441e/route.geojson',
    import.meta.url,
  );

  it('acepta el esquema exportado por GeoZigZag aunque la línea no sea la primera feature', () => {
    const route = createCompatibleRoute();
    const line = route.features.shift();
    route.features.push(line!);

    expect(parseGeoZigZagRouteGeoJSON(route)).toEqual({
      coordinates: [[-6.2, 42.3], [-6.21, 42.31]],
      waypoints: [[-6.2, 42.3], [-6.21, 42.31]],
    });
  });

  it('rechaza coordenadas WGS84 inválidas', () => {
    const route = createCompatibleRoute();
    route.features[0].geometry.coordinates[1] = [-6.21, 91];

    expect(() => parseGeoZigZagRouteGeoJSON(route)).toThrow('coordenadas WGS84 no válidas');
  });

  it('rechaza múltiples LineString', () => {
    const route = createCompatibleRoute();
    route.features.push({
      type: 'Feature',
      properties: { name: 'route', waypoint_count: 2 },
      geometry: { type: 'LineString', coordinates: [[-6.2, 42.3], [-6.21, 42.31]] },
    });

    expect(() => parseGeoZigZagRouteGeoJSON(route)).toThrow('exactamente un LineString');
  });

  it('rechaza índices de waypoint duplicados', () => {
    const route = createCompatibleRoute();
    route.features[2].properties.index = 0;

    expect(() => parseGeoZigZagRouteGeoJSON(route)).toThrow('duplicados o fuera de rango');
  });

  it('rechaza waypoints con coordenadas incoherentes', () => {
    const route = createCompatibleRoute();
    route.features[2].geometry.coordinates = [-6.22, 42.31];

    expect(() => parseGeoZigZagRouteGeoJSON(route)).toThrow('no coincide con el recorrido');
  });

  it('rechaza un field.geojson poligonal', () => {
    const field = {
      type: 'FeatureCollection',
      features: [{
        type: 'Feature',
        properties: { missionAreaId: 'area-1' },
        geometry: {
          type: 'Polygon',
          coordinates: [[[-6.2, 42.3], [-6.21, 42.3], [-6.2, 42.3]]],
        },
      }],
    };

    expect(() => parseGeoZigZagRouteGeoJSON(field)).toThrow('exactamente un LineString');
  });

  it.skipIf(!existsSync(realRouteUrl))('acepta la ruta real de 2885 waypoints cuando está disponible', () => {
    const realRoute = JSON.parse(readFileSync(realRouteUrl, 'utf8')) as unknown;
    const parsedRoute = parseGeoZigZagRouteGeoJSON(realRoute);

    expect(parsedRoute.coordinates).toHaveLength(2885);
    expect(parsedRoute.waypoints).toHaveLength(2885);
  });
});
