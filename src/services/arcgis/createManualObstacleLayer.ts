import Graphic from '@arcgis/core/Graphic';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';
import SimpleLineSymbol from '@arcgis/core/symbols/SimpleLineSymbol';

import type { ManualObstacle } from '../../types/ManualObstacle';
import { t } from '../../i18n';

function createManualObstacleSymbol(): SimpleFillSymbol {
  return new SimpleFillSymbol({
    color: [234, 88, 12, 0.25],
    outline: new SimpleLineSymbol({ color: '#C2410C', width: 2.5 }),
  });
}

export function createManualObstacleLayer(): GraphicsLayer {
  return new GraphicsLayer({ id: 'manual-obstacles', title: t('layers.obstacles'), listMode: 'hide' });
}

export function updateManualObstacleGraphics(layer: GraphicsLayer, obstacles: ManualObstacle[]) {
  layer.removeAll();
  layer.addMany(obstacles.map((obstacle) => new Graphic({
    geometry: obstacle.geometry.clone(),
    symbol: createManualObstacleSymbol(),
    attributes: { obstacleId: obstacle.id, areaM2: obstacle.areaM2 },
  })));
}
