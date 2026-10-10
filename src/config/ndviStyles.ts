export const NDVI_VALUE_RANGE = {
  minimum: -1,
  maximum: 1,
} as const;

export const NDVI_COLOR_STOPS = [
  '#F1F5F9',
  '#D9F99D',
  '#86EFAC',
  '#22C55E',
  '#166534',
] as const;

export const NDVI_LAYER_OPACITY = 0.75;

export const NDVI_LEGEND_TICKS = ['-1', '-0.5', '0', '0.5', '1'] as const;

export const ndviLegendGradient = `linear-gradient(90deg, ${NDVI_COLOR_STOPS.join(', ')})`;
