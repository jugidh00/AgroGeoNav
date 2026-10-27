import Graphic from '@arcgis/core/Graphic';
import type Point from '@arcgis/core/geometry/Point';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';
import SimpleLineSymbol from '@arcgis/core/symbols/SimpleLineSymbol';
import SimpleMarkerSymbol from '@arcgis/core/symbols/SimpleMarkerSymbol';

import type { MissionArea } from '../../types/MissionArea';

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
