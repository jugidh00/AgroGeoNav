import type Graphic from '@arcgis/core/Graphic';
import type GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import type MapView from '@arcgis/core/views/MapView';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';
import SimpleLineSymbol from '@arcgis/core/symbols/SimpleLineSymbol';
import type { CreateEvent } from '@arcgis/core/widgets/Sketch/types';

import '@arcgis/map-components/components/arcgis-sketch';

type DrawingMode = 'sigpac' | 'obstacle';

interface CreateDrawingSketchOptions {
  view: MapView;
  selectionLayer: GraphicsLayer;
  obstacleLayer: GraphicsLayer;
  onSelectionDrawingChanged?: (active: boolean) => void;
  onSelectionComplete?: (selection: { graphic: Graphic; tool: CreateEvent['tool'] }) => void | Promise<void>;
  onObstacleDrawingChanged?: (active: boolean) => void;
  onObstacleComplete?: (graphic: Graphic) => void | Promise<void>;
}

const selectionSymbol = new SimpleFillSymbol({
  color: [96, 165, 250, 0.13],
  outline: new SimpleLineSymbol({ color: '#2563EB', width: 2 }),
});

const obstacleSymbol = new SimpleFillSymbol({
  color: [234, 88, 12, 0.18],
  outline: new SimpleLineSymbol({ color: '#C2410C', width: 2.5 }),
});

function keepOnlyActiveSelection(layer: GraphicsLayer, activeGraphic: Graphic) {
  const graphicsToRemove = layer.graphics.toArray().filter((graphic) => graphic !== activeGraphic);
  if (graphicsToRemove.length > 0) layer.removeMany(graphicsToRemove);
}

export function createDrawingSketch({
  view,
  selectionLayer,
  obstacleLayer,
  onSelectionDrawingChanged,
  onSelectionComplete,
  onObstacleDrawingChanged,
  onObstacleComplete,
}: CreateDrawingSketchOptions) {
  const sketch = document.createElement('arcgis-sketch') as HTMLArcgisSketchElement;
  let activeMode: DrawingMode | null = null;

  sketch.defaultGraphicsLayerDisabled = true;
  sketch.view = view;
  sketch.layer = selectionLayer;
  sketch.availableCreateTools = ['rectangle'];
  sketch.creationMode = 'single';
  sketch.hideCreateToolsPoint = true;
  sketch.hideCreateToolsMultipoint = true;
  sketch.hideCreateToolsPolyline = true;
  sketch.hideCreateToolsPolygon = true;
  sketch.hideCreateToolsCircle = true;
  sketch.hideDuplicateButton = true;
  sketch.hideSelectionToolsLassoSelection = true;
  sketch.hideSelectionToolsRectangleSelection = true;
  sketch.hideSettingsMenu = true;
  sketch.hideUndoRedoMenu = false;
  sketch.polygonSymbol = selectionSymbol;

  function setModeStyle(mode: DrawingMode) {
    sketch.layer = mode === 'obstacle' ? obstacleLayer : selectionLayer;
    sketch.polygonSymbol = mode === 'obstacle' ? obstacleSymbol : selectionSymbol;
  }

  function notifyDrawingState(mode: DrawingMode, active: boolean) {
    if (mode === 'obstacle') onObstacleDrawingChanged?.(active);
    else onSelectionDrawingChanged?.(active);
  }

  function finishActiveMode() {
    if (!activeMode) return;
    const mode = activeMode;
    activeMode = null;
    notifyDrawingState(mode, false);
    setModeStyle('sigpac');
  }

  async function handleCreate(event: CustomEvent<CreateEvent>) {
    if (event.detail.state === 'start' || event.detail.state === 'active') {
      const mode = activeMode ?? 'sigpac';
      activeMode = mode;
      notifyDrawingState(mode, true);
      return;
    }

    if (event.detail.state === 'cancel') {
      finishActiveMode();
      return;
    }

    if (event.detail.state !== 'complete' || !event.detail.graphic) return;
    const mode = activeMode ?? 'sigpac';
    const graphic = event.detail.graphic;
    finishActiveMode();

    if (mode === 'obstacle') {
      try {
        await onObstacleComplete?.(graphic);
      } finally {
        obstacleLayer.remove(graphic);
      }
      return;
    }

    keepOnlyActiveSelection(selectionLayer, graphic);
    void onSelectionComplete?.({ graphic, tool: event.detail.tool });
  }

  function cancel() {
    if (!activeMode) return;
    sketch.cancel();
    finishActiveMode();
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') cancel();
  }

  sketch.addEventListener('arcgisCreate', handleCreate);
  window.addEventListener('keydown', handleKeyDown);

  return {
    element: sketch,
    startObstacle() {
      cancel();
      activeMode = 'obstacle';
      setModeStyle('obstacle');
      notifyDrawingState('obstacle', true);
      sketch.create('rectangle');
    },
    cancel,
    dispose() {
      cancel();
      sketch.removeEventListener('arcgisCreate', handleCreate);
      window.removeEventListener('keydown', handleKeyDown);
      void sketch.destroy();
    },
  };
}
