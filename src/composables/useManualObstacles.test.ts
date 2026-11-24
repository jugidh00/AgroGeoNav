import Polygon from '@arcgis/core/geometry/Polygon';
import { describe, expect, it } from 'vitest';

import { useManualObstacles } from './useManualObstacles';

describe('useManualObstacles', () => {
  it('removes and clears only its independent obstacle state', () => {
    const { manualObstacles, addManualObstacle, removeManualObstacle, clearManualObstacles } = useManualObstacles();
    const geometry = new Polygon({ spatialReference: { wkid: 4326 }, rings: [[[-5.58, 42.6], [-5.579, 42.6], [-5.58, 42.601], [-5.58, 42.6]]] });
    addManualObstacle({ id: 'one', geometry, areaM2: 10 });
    addManualObstacle({ id: 'two', geometry, areaM2: 20 });

    removeManualObstacle('one');
    expect(manualObstacles.value.map(({ id }) => id)).toEqual(['two']);

    clearManualObstacles();
    expect(manualObstacles.value).toEqual([]);
  });
});
