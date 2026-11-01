import Graphic from '@arcgis/core/Graphic';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import SimpleLineSymbol from '@arcgis/core/symbols/SimpleLineSymbol';
import SimpleMarkerSymbol from '@arcgis/core/symbols/SimpleMarkerSymbol';

import type { ManualObstacle } from '../../types/ManualObstacle';
import { t } from '../../i18n';

function createManualObstacleSymbol(): SimpleMarkerSymbol {
  return new SimpleMarkerSymbol({
    style: 'x',
    color: '#EF4444',
    size: 24,
    outline: new SimpleLineSymbol({ color: '#FFFFFF', width: 2.5 }),
  });
}

export function createManualObstacleLayer(): GraphicsLayer {
  return new GraphicsLayer({ id: 'manual-obstacles', title: t('layers.obstacles'), listMode: 'hide' });
}

export function updateManualObstacleGraphics(layer: GraphicsLayer, obstacles: ManualObstacle[]) {
  layer.removeAll();
  layer.addMany(obstacles.flatMap((obstacle) => {
    const center = obstacle.geometry.extent?.center;
    if (!center) return [];
    return [new Graphic({
      // Keep the polygon in state for routing; only its completed map graphic is a marker.
      geometry: center.clone(),
      symbol: createManualObstacleSymbol(),
      attributes: { obstacleId: obstacle.id, areaM2: obstacle.areaM2 },
    })];
  }));
}
