import Polygon from '@arcgis/core/geometry/Polygon';
import Point from '@arcgis/core/geometry/Point';
import SimpleMarkerSymbol from '@arcgis/core/symbols/SimpleMarkerSymbol';
import { describe, expect, it } from 'vitest';

import { createManualObstacleLayer, updateManualObstacleGraphics } from './createManualObstacleLayer';

if (!('withResolvers' in Promise)) {
  Object.defineProperty(Promise, 'withResolvers', {
    value: <T>() => {
      let resolve!: (value: T | PromiseLike<T>) => void;
      let reject!: (reason?: unknown) => void;
      const promise = new Promise<T>((resolvePromise, rejectPromise) => {
        resolve = resolvePromise;
        reject = rejectPromise;
      });
      return { promise, resolve, reject };
    },
  });
}

describe('updateManualObstacleGraphics', () => {
  it('renders a centered X without replacing the retained obstacle polygon', () => {
    const geometry = new Polygon({
      rings: [[[-5.01, 42], [-5, 42], [-5, 42.01], [-5.01, 42.01], [-5.01, 42]]],
      spatialReference: { wkid: 4326 },
    });
    const layer = createManualObstacleLayer();

    updateManualObstacleGraphics(layer, [{ id: 'obstacle-1', geometry, areaM2: 10 }]);

    const graphic = layer.graphics.getItemAt(0);
    if (!graphic) throw new Error('Expected the obstacle marker graphic.');
    const symbol = graphic.symbol as SimpleMarkerSymbol;
    expect(graphic.geometry?.type).toBe('point');
    const marker = graphic.geometry as Point;
    expect(marker.x).toBeCloseTo(geometry.extent?.center.x ?? 0);
    expect(marker.y).toBeCloseTo(geometry.extent?.center.y ?? 0);
    expect(symbol.style).toBe('x');
    expect(symbol.size).toBe(24);
    expect(geometry.type).toBe('polygon');
    expect(geometry.rings).toHaveLength(1);
  });
});
