import Graphic from '@arcgis/core/Graphic';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';
import SimpleLineSymbol from '@arcgis/core/symbols/SimpleLineSymbol';

import type { MissionArea } from '../../types/MissionArea';

function createMissionAreaSymbol(): SimpleFillSymbol {
  return new SimpleFillSymbol({
    color: [250, 204, 21, 0.2],
    outline: new SimpleLineSymbol({
      color: [161, 98, 7, 1],
      width: 3,
    }),
  });
}

export function createMissionAreaLayer(): GraphicsLayer {
  return new GraphicsLayer({
    id: 'mission-area',
    title: 'Zona de misión',
    listMode: 'hide',
  });
}

export function updateMissionAreaGraphics(
  layer: GraphicsLayer,
  missionAreas: MissionArea[],
) {
  layer.removeAll();

  if (missionAreas.length === 0) {
    return;
  }

  layer.addMany(missionAreas.map((missionArea) => new Graphic({
    geometry: missionArea.geometry.clone(),
    symbol: createMissionAreaSymbol(),
  })));
}
