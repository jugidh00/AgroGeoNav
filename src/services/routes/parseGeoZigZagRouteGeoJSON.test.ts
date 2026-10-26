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

function setContainment(route: ReturnType<typeof createCompatibleRoute>, containment: unknown) {
  (route.features[0].properties as Record<string, unknown>).containment = containment;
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

    const parsed = parseGeoZigZagRouteGeoJSON(route);
    expect(parsed.coordinates).toEqual([[-6.2, 42.3], [-6.21, 42.31]]);
    expect(parsed.waypoints).toEqual([[-6.2, 42.3], [-6.21, 42.31]]);
    expect(parsed.statistics).toMatchObject({ waypointCount: 2, distanceApproximate: true });
  });

  it('rechaza coordenadas WGS84 inválidas', () => {
    const route = createCompatibleRoute();
    route.features[0].geometry.coordinates[1] = [-6.21, 91];

    expect(() => parseGeoZigZagRouteGeoJSON(route)).toThrow('coordenadas WGS84 no válidas');
  });

  it('rechaza múltiples LineString', () => {
    const route = createCompatibleRoute();
    (route.features as Array<unknown>).push({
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

  it('acepta metadatos de contención correctos', () => {
    const route = createCompatibleRoute();
    setContainment(route, {
      status: 'outside',
      segment_tolerance_m: 0.000001,
      total_segments: 1,
      outside_segment_count: 1,
      outside_segment_indices: [0],
      segment_index_description: 'Segment i joins waypoints i and i+1; indices are zero-based.',
    });

    expect(parseGeoZigZagRouteGeoJSON(route).containment).toEqual({
      status: 'outside',
      toleranceM: 0.000001,
      outsideSegmentIndices: [0],
    });
  });

  it('keeps an outside diagnostic compatible without a working polygon', () => {
    const route = createCompatibleRoute();
    setContainment(route, {
      status: 'outside', segment_tolerance_m: 0.000001, total_segments: 1,
      outside_segment_count: 1, outside_segment_indices: [0],
      segment_index_description: 'Segment i joins waypoints i and i+1; indices are zero-based.',
    });
    const parsed = parseGeoZigZagRouteGeoJSON(route);
    expect(parsed.containment?.status).toBe('outside');
    expect(parsed.workingPolygon).toBeUndefined();
  });

  it('acepta estadísticas opcionales y margen interior', () => {
    const route = createCompatibleRoute();
    setContainment(route, { status: 'contained', segment_tolerance_m: 0.000001, total_segments: 1, outside_segment_count: 0, outside_segment_indices: [], segment_index_description: 'Segment i joins waypoints i and i+1; indices are zero-based.', inner_margin_m: 1 });
    (route.features[0].properties as Record<string, unknown>).coverage_statistics = { distance_m: 1200.5, coverage_rows: 4 };
    expect(parseGeoZigZagRouteGeoJSON(route).statistics).toEqual({ waypointCount: 2, distanceM: 1200.5, distanceApproximate: false, coverageRows: 4, innerMarginM: 1 });
  });

  it('keeps legacy statistics approximate and unavailable rows', () => {
    const statistics = parseGeoZigZagRouteGeoJSON(createCompatibleRoute()).statistics;
    expect(statistics.distanceApproximate).toBe(true);
    expect(statistics.coverageRows).toBeUndefined();
    expect(statistics.innerMarginM).toBeUndefined();
  });

  it('keeps valid Point orientations ordered by index', () => {
    const route = createCompatibleRoute();
    Object.assign(route.features[1].properties, { yaw: 0, qx: 0, qy: 0, qz: 0, qw: 1 });
    Object.assign(route.features[2].properties, { yaw: 0, qx: 0, qy: 0, qz: 0, qw: 1 });
    route.features.reverse();
    expect(parseGeoZigZagRouteGeoJSON(route).waypointOrientations?.map((waypoint) => waypoint.index)).toEqual([0, 1]);
  });

  it('allows visualization but disables YAML data for invalid orientations', () => {
    const route = createCompatibleRoute();
    Object.assign(route.features[1].properties, { yaw: 0, qx: 0, qy: 0, qz: 1, qw: 0 });
    expect(parseGeoZigZagRouteGeoJSON(route).waypointOrientations).toBeUndefined();
  });

  it('acepta un polígono interior opcional sin romper la ruta', () => {
    const route = createCompatibleRoute();
    (route.features as Array<unknown>).push({
      type: 'Feature',
      properties: { name: 'working_polygon', inner_margin_m: 1 },
      geometry: { type: 'Polygon', coordinates: [[[-6.2, 42.3], [-6.21, 42.3], [-6.21, 42.31], [-6.2, 42.3]]] },
    });

    expect(parseGeoZigZagRouteGeoJSON(route).workingPolygon).toEqual([
      [-6.2, 42.3], [-6.21, 42.3], [-6.21, 42.31], [-6.2, 42.3],
    ]);
  });

  it('rechaza un polígono interior sin cerrar', () => {
    const route = createCompatibleRoute();
    (route.features as Array<unknown>).push({
      type: 'Feature',
      properties: { name: 'working_polygon' },
      geometry: { type: 'Polygon', coordinates: [[[-6.2, 42.3], [-6.21, 42.3], [-6.21, 42.31]]] },
    });

    expect(() => parseGeoZigZagRouteGeoJSON(route)).toThrow('debe estar cerrado');
  });

  it('rechaza metadatos de contención con índices fuera de rango', () => {
    const route = createCompatibleRoute();
    setContainment(route, {
      status: 'outside',
      segment_tolerance_m: 0.000001,
      total_segments: 1,
      outside_segment_count: 1,
      outside_segment_indices: [1],
      segment_index_description: 'Segment i joins waypoints i and i+1; indices are zero-based.',
    });

    expect(() => parseGeoZigZagRouteGeoJSON(route)).toThrow('índices de segmentos exteriores');
  });

  it('rechaza metadatos de contención con un total incoherente', () => {
    const route = createCompatibleRoute();
    setContainment(route, {
      status: 'contained',
      segment_tolerance_m: 0.000001,
      total_segments: 2,
      outside_segment_count: 0,
      outside_segment_indices: [],
      segment_index_description: 'Segment i joins waypoints i and i+1; indices are zero-based.',
    });

    expect(() => parseGeoZigZagRouteGeoJSON(route)).toThrow('metadatos de contención');
  });

  it.skipIf(!existsSync(realRouteUrl))('acepta la ruta real de 2885 waypoints cuando está disponible', () => {
    const realRoute = JSON.parse(readFileSync(realRouteUrl, 'utf8')) as unknown;
    const parsedRoute = parseGeoZigZagRouteGeoJSON(realRoute);

    expect(parsedRoute.coordinates).toHaveLength(2885);
    expect(parsedRoute.waypoints).toHaveLength(2885);
  });
});
