import Graphic from '@arcgis/core/Graphic';
import type Polygon from '@arcgis/core/geometry/Polygon';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import GroupLayer from '@arcgis/core/layers/GroupLayer';
import ImageryTileLayer from '@arcgis/core/layers/ImageryTileLayer';
import RasterStretchRenderer from '@arcgis/core/renderers/RasterStretchRenderer';
import MultipartColorRamp from '@arcgis/core/rest/support/MultipartColorRamp';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';

import {
  NDVI_COLOR_STOPS,
  NDVI_LAYER_OPACITY,
  NDVI_VALUE_RANGE,
} from '../../config/ndviStyles';

const NDVI_RASTER_BASE_URL = 'http://127.0.0.1:8000/rasters';


interface CreateNdviLayerOptions {
  filename: string;
  missionAreaId: string;
  recinto: number | null;
  geometry: Polygon;
}


export function getNdviRasterUrl(filename: string): string {
  return `${NDVI_RASTER_BASE_URL}/${encodeURIComponent(filename)}`;
}


export function createNdviLayer({
  filename,
  missionAreaId,
  recinto,
  geometry,
}: CreateNdviLayerOptions): GroupLayer {
  const titleReference = recinto ?? missionAreaId;
  const renderer = new RasterStretchRenderer({
    stretchType: 'min-max',
    customStatistics: [{
      min: NDVI_VALUE_RANGE.minimum,
      max: NDVI_VALUE_RANGE.maximum,
    }],
    dynamicRangeAdjustment: false,
    colorRamp: new MultipartColorRamp({
      colorRamps: NDVI_COLOR_STOPS.slice(0, -1).map((fromColor, index) => ({
        algorithm: 'lab-lch',
        fromColor,
        toColor: NDVI_COLOR_STOPS[index + 1],
      })),
    }),
  });

  const ndviLayer = new ImageryTileLayer({
    id: `ndvi-${missionAreaId}`,
    title: `NDVI - Recinto ${titleReference}`,
    url: getNdviRasterUrl(filename),
    opacity: NDVI_LAYER_OPACITY,
    legendEnabled: false,
    listMode: 'hide',
    renderer,
  });

  const maskLayer = new GraphicsLayer({
    id: `ndvi-mask-${missionAreaId}`,
    title: `Máscara NDVI - Recinto ${titleReference}`,
    blendMode: 'destination-in',
    listMode: 'hide',
    graphics: [new Graphic({
      geometry: geometry.clone(),
      symbol: new SimpleFillSymbol({
        color: [255, 255, 255, 1],
        outline: null,
      }),
    })],
  });

  return new GroupLayer({
    id: `ndvi-group-${missionAreaId}`,
    title: `NDVI - Recinto ${titleReference}`,
    listMode: 'hide',
    layers: [ndviLayer, maskLayer],
  });
}
