import Graphic from '@arcgis/core/Graphic';
import Point from '@arcgis/core/geometry/Point';
import Polyline from '@arcgis/core/geometry/Polyline';
import Polygon from '@arcgis/core/geometry/Polygon';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import SimpleLineSymbol from '@arcgis/core/symbols/SimpleLineSymbol';
import SimpleMarkerSymbol from '@arcgis/core/symbols/SimpleMarkerSymbol';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';

import type { GeoZigZagRoute } from '../routes/parseGeoZigZagRouteGeoJSON';

const WGS84_SPATIAL_REFERENCE = { wkid: 4326 };

function createRouteSymbol(): SimpleLineSymbol {
  return new SimpleLineSymbol({
    color: '#f97316',
    width: 3,
  });
}

function createWaypointSymbol(): SimpleMarkerSymbol {
  return new SimpleMarkerSymbol({
    color: '#fff7ed',
    outline: {
      color: '#9a3412',
      width: 1,
    },
    size: 4,
    style: 'circle',
  });
}

function createOutsideSegmentSymbol(): SimpleLineSymbol {
  return new SimpleLineSymbol({
    color: '#dc2626',
    width: 5,
  });
}

function createWorkingPolygonSymbol(): SimpleFillSymbol {
  return new SimpleFillSymbol({ color: [22, 163, 74, 0.08], outline: { color: '#16a34a', width: 1.5, style: 'dash' } });
}

export function createRouteLayer(): GraphicsLayer {
  return new GraphicsLayer({
    id: 'route-layer',
    title: 'Ruta cargada',
    listMode: 'hide',
  });
}

export function createWaypointLayer(): GraphicsLayer {
  return new GraphicsLayer({
    id: 'waypoint-layer',
    title: 'Waypoints de ruta',
    listMode: 'hide',
  });
}

export function createOutsideRouteSegmentsLayer(): GraphicsLayer {
  return new GraphicsLayer({
    id: 'outside-route-segments-layer',
    title: 'Tramos fuera de la parcela',
    listMode: 'hide',
  });
}

export function createWorkingPolygonLayer(): GraphicsLayer {
  return new GraphicsLayer({ id: 'working-polygon-layer', title: 'Polígono interior de trabajo', listMode: 'hide' });
}

export function updateRouteGraphics(
  routeLayer: GraphicsLayer,
  workingPolygonLayer: GraphicsLayer,
  outsideRouteSegmentsLayer: GraphicsLayer,
  waypointLayer: GraphicsLayer,
  route: GeoZigZagRoute | null,
): Polyline | null {
  routeLayer.removeAll();
  workingPolygonLayer.removeAll();
  outsideRouteSegmentsLayer.removeAll();
  waypointLayer.removeAll();

  if (!route) {
    return null;
  }

  const geometry = new Polyline({
    paths: [route.coordinates],
    spatialReference: WGS84_SPATIAL_REFERENCE,
  });

  if (route.workingPolygon) {
    workingPolygonLayer.add(new Graphic({ geometry: new Polygon({ rings: [route.workingPolygon], spatialReference: WGS84_SPATIAL_REFERENCE }), symbol: createWorkingPolygonSymbol(), popupTemplate: null }));
  }

  routeLayer.add(new Graphic({
    geometry,
    symbol: createRouteSymbol(),
    popupTemplate: null,
  }));

  if (route.containment?.status === 'outside') {
    outsideRouteSegmentsLayer.addMany(route.containment.outsideSegmentIndices.map((index) => new Graphic({
      geometry: new Polyline({
        paths: [[route.coordinates[index], route.coordinates[index + 1]]],
        spatialReference: WGS84_SPATIAL_REFERENCE,
      }),
      symbol: createOutsideSegmentSymbol(),
      popupTemplate: null,
    })));
  }

  waypointLayer.addMany(route.waypoints.map((coordinates) => new Graphic({
    geometry: new Point({
      longitude: coordinates[0],
      latitude: coordinates[1],
      spatialReference: WGS84_SPATIAL_REFERENCE,
    }),
    symbol: createWaypointSymbol(),
    popupTemplate: null,
  })));

  return geometry;
}
