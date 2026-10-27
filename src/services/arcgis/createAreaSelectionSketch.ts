import type Graphic from '@arcgis/core/Graphic';
import type GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import type MapView from '@arcgis/core/views/MapView';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';
import SimpleLineSymbol from '@arcgis/core/symbols/SimpleLineSymbol';
import type { CreateEvent } from '@arcgis/core/widgets/Sketch/types';

import '@arcgis/map-components/components/arcgis-sketch';

interface CreateAreaSelectionSketchOptions {
  view: MapView;
  layer: GraphicsLayer;
  onDrawingStateChange?: (active: boolean) => void;
  onSelectionComplete?: (selection: {
    graphic: Graphic;
    tool: CreateEvent['tool'];
  }) => void | Promise<void>;
}

function logSelectedGeometry(graphic: Graphic) {
  const geometry = graphic.geometry;

  if (!geometry) {
    return;
  }

  console.info('Zona seleccionada:', {
    geometryType: geometry.type,
    geometry: geometry.toJSON(),
    spatialReference: geometry.spatialReference?.toJSON(),
    extent: geometry.extent?.toJSON(),
  });
}

function keepOnlyActiveSelection(layer: GraphicsLayer, activeGraphic: Graphic) {
  const graphicsToRemove = layer.graphics
    .toArray()
    .filter((graphic) => graphic !== activeGraphic);

  if (graphicsToRemove.length > 0) {
    layer.removeMany(graphicsToRemove);
  }
}

export function createAreaSelectionSketch({
  view,
  layer,
  onDrawingStateChange,
  onSelectionComplete,
}: CreateAreaSelectionSketchOptions): HTMLArcgisSketchElement {
  const sketch = document.createElement('arcgis-sketch') as HTMLArcgisSketchElement;

  sketch.view = view;
  sketch.layer = layer;

  sketch.availableCreateTools = ['polygon', 'rectangle'];
  sketch.creationMode = 'single';

  sketch.hideCreateToolsPoint = true;
  sketch.hideCreateToolsPolyline = true;
  sketch.hideCreateToolsCircle = true;
  sketch.hideDuplicateButton = true;
  sketch.hideSelectionToolsLassoSelection = true;
  sketch.hideSelectionToolsRectangleSelection = true;

  sketch.polygonSymbol = new SimpleFillSymbol({
    color: [96, 165, 250, 0.13],
    outline: new SimpleLineSymbol({
      color: '#2563EB',
      width: 2,
    }),
  });

  sketch.addEventListener('arcgisCreate', (event: CustomEvent<CreateEvent>) => {
    if (event.detail.state === 'start' || event.detail.state === 'active') {
      onDrawingStateChange?.(true);
      return;
    }

    if (event.detail.state === 'cancel') {
      onDrawingStateChange?.(false);
      return;
    }

    if (event.detail.state !== 'complete') {
      return;
    }

    onDrawingStateChange?.(false);

    const graphic = event.detail.graphic;

    if (!graphic || !graphic.geometry) {
      return;
    }

    keepOnlyActiveSelection(layer, graphic);
    logSelectedGeometry(graphic);

    void onSelectionComplete?.({
      graphic,
      tool: event.detail.tool,
    });
  });

  return sketch;
}
