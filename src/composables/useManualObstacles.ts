import { shallowRef } from 'vue';

import type { ManualObstacle } from '../types/ManualObstacle';

export function useManualObstacles() {
  const manualObstacles = shallowRef<ManualObstacle[]>([]);

  function addManualObstacle(obstacle: ManualObstacle) {
    manualObstacles.value = [...manualObstacles.value, obstacle];
  }

  function removeManualObstacle(id: string) {
    manualObstacles.value = manualObstacles.value.filter((obstacle) => obstacle.id !== id);
  }

  function clearManualObstacles() {
    manualObstacles.value = [];
  }

  return {
    manualObstacles,
    addManualObstacle,
    removeManualObstacle,
    clearManualObstacles,
  };
}
