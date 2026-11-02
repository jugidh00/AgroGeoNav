import Graphic from '@arcgis/core/Graphic';
import type Point from '@arcgis/core/geometry/Point';
import PointGeometry from '@arcgis/core/geometry/Point';
import Polyline from '@arcgis/core/geometry/Polyline';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';
import SimpleLineSymbol from '@arcgis/core/symbols/SimpleLineSymbol';
import SimpleMarkerSymbol from '@arcgis/core/symbols/SimpleMarkerSymbol';

import type { MissionArea } from '../../types/MissionArea';
import type { AccessRoute } from '../routes/accessRouteApi';

const WGS84 = { wkid: 4326 };

function createAccessStartSymbol(): SimpleMarkerSymbol {
  return new SimpleMarkerSymbol({
    color: '#0f766e',
    outline: { color: '#ffffff', width: 1.5 },
    size: 10,
    style: 'circle',
  });
}

function createAccessDestinationSymbol(): SimpleFillSymbol {
  return new SimpleFillSymbol({
    color: [14, 116, 144, 0.1],
    outline: new SimpleLineSymbol({ color: '#0e7490', width: 3 }),
  });
}

export function createAccessStartLayer(): GraphicsLayer {
  return new GraphicsLayer({ id: 'access-start-layer', title: 'Punto de inicio de acceso', listMode: 'hide' });
}

export function createAccessDestinationLayer(): GraphicsLayer {
  return new GraphicsLayer({ id: 'access-destination-layer', title: 'Recinto destino de acceso', listMode: 'hide' });
}

export function createAccessRouteLayer(): GraphicsLayer {
  return new GraphicsLayer({ id: 'access-route-layer', title: 'Ruta de acceso por red', listMode: 'hide' });
}

export function createAccessGapLayer(): GraphicsLayer {
  return new GraphicsLayer({ id: 'access-gap-layer', title: 'Separación pendiente hasta el recinto', listMode: 'hide' });
}

export function createCoverageLinkLayer(): GraphicsLayer {
  return new GraphicsLayer({ id: 'coverage-link-layer', title: 'Enlace interior a cobertura', listMode: 'hide' });
}

export function updateCoverageLinkGraphic(layer: GraphicsLayer, coordinates: [number, number][] | null): void {
  layer.removeAll();
  if (coordinates && coordinates.length >= 2) {
    layer.add(new Graphic({ geometry: new Polyline({ paths: [coordinates], spatialReference: WGS84 }), symbol: new SimpleLineSymbol({ color: '#7c3aed', width: 3 }), popupTemplate: null }));
  }
}

export function createAccessMarkersLayer(): GraphicsLayer {
  return new GraphicsLayer({ id: 'access-markers-layer', title: 'Puntos de aproximación', listMode: 'hide' });
}

export function createAccessRequestedEntryLayer(): GraphicsLayer {
  return new GraphicsLayer({ id: 'access-requested-entry-layer', title: 'Aproximación solicitada', listMode: 'hide' });
}

export function updateAccessStartGraphic(layer: GraphicsLayer, start: Point | null): void {
  layer.removeAll();

  if (start) {
    layer.add(new Graphic({ geometry: start.clone(), symbol: createAccessStartSymbol(), popupTemplate: null }));
  }
}

export function updateAccessDestinationGraphic(layer: GraphicsLayer, destination: MissionArea | null): void {
  layer.removeAll();

  if (destination) {
    layer.add(new Graphic({ geometry: destination.geometry.clone(), symbol: createAccessDestinationSymbol(), popupTemplate: null }));
  }
}

export function updateAccessRequestedEntryGraphic(layer: GraphicsLayer, entry: Point | null): void {
  layer.removeAll();
  if (entry) {
    layer.add(new Graphic({
      geometry: entry.clone(),
      symbol: new SimpleMarkerSymbol({ color: '#a855f7', size: 9, style: 'diamond', outline: { color: '#ffffff', width: 1.25 } }),
      popupTemplate: null,
    }));
  }
}

export function updateAccessRouteGraphics(
  routeLayer: GraphicsLayer,
  gapLayer: GraphicsLayer,
  markersLayer: GraphicsLayer,
  route: AccessRoute | null,
): void {
  routeLayer.removeAll();
  gapLayer.removeAll();
  markersLayer.removeAll();
  if (!route) return;
  routeLayer.add(new Graphic({
    geometry: new Polyline({ paths: [route.coordinates], spatialReference: WGS84 }),
    symbol: new SimpleLineSymbol({ color: '#0f766e', width: 3 }),
    popupTemplate: null,
  }));
  gapLayer.add(new Graphic({
    geometry: new Polyline({ paths: [[route.networkEndpoint, route.proposedEntry]], spatialReference: WGS84 }),
    symbol: new SimpleLineSymbol({ color: '#64748b', width: 2, style: 'dash' }),
    popupTemplate: null,
  }));
  const marker = (coordinates: [number, number], color: string, size: number) => new Graphic({
    geometry: new PointGeometry({ longitude: coordinates[0], latitude: coordinates[1], spatialReference: WGS84 }),
    symbol: new SimpleMarkerSymbol({ color, size, outline: { color: '#ffffff', width: 1.25 } }),
    popupTemplate: null,
  });
  markersLayer.addMany([
    marker(route.proposedEntry, '#0891b2', 10),
    marker(route.networkEndpoint, '#0f766e', 9),
  ]);
}
