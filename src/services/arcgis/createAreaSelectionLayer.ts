import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';

export function createAreaSelectionLayer(): GraphicsLayer {
  return new GraphicsLayer({
    id: 'area-selection',
    title: 'Zona seleccionada',
  });
}
