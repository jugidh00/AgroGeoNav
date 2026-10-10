<script setup lang="ts">
import { nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue';

import { useArcgisMap } from '../../composables/useArcgisMap';
import MissionAreaPanel from './MissionAreaPanel.vue';
import NdviLegend from './NdviLegend.vue';
import NdviVisibilityControl from './NdviVisibilityControl.vue';
import SigpacLegend from './SigpacLegend.vue';

const {
  mapContainer,
  view,
  loading,
  basemapWarning,
  error,
  selectedMissionAreas,
  ndviVisible,
  initialize,
  destroy,
  removeMissionAreaFromMap,
  clearMissionSelection,
  setNdviVisible,
} = useArcgisMap();

const ndviControlContainer = ref<HTMLDivElement | null>(null);

watch(view, async (mapView) => {
  if (!mapView) {
    return;
  }

  await nextTick();

  if (ndviControlContainer.value) {
    mapView.ui.add(ndviControlContainer.value, {
      position: 'top-left',
      index: 1,
    });
  }
});

onMounted(() => {
  void initialize();
});

onBeforeUnmount(() => {
  destroy();
});
</script>

<template>
  <div class="arcgis-map">
    <div
      v-if="error"
      class="arcgis-map__status arcgis-map__status--error"
    >
      {{ error }}
    </div>

    <div
      v-else
      ref="mapContainer"
      class="arcgis-map__view"
    ></div>

    <div
      v-if="loading && !error"
      class="arcgis-map__overlay"
    >
      Cargando mapa...
    </div>

    <div
      v-if="!error && basemapWarning"
      class="arcgis-map__warning"
    >
      {{ basemapWarning }}
    </div>

    <MissionAreaPanel
      v-if="selectedMissionAreas.length > 0"
      class="arcgis-map__mission"
      :mission-areas="selectedMissionAreas"
      @remove="removeMissionAreaFromMap"
      @clear="clearMissionSelection"
    />

    <div
      v-if="!error"
      ref="ndviControlContainer"
    >
      <NdviVisibilityControl
        :model-value="ndviVisible"
        @update:model-value="setNdviVisible"
      />
    </div>

    <NdviLegend v-if="!error" class="arcgis-map__ndvi-legend" />
    <SigpacLegend v-if="!error" class="arcgis-map__sigpac-legend" />
  </div>
</template>

<style scoped>
.arcgis-map {
  position: relative;
  width: 100%;
  height: 100%;
}

.arcgis-map__view {
  width: 100%;
  height: 100%;
}

.arcgis-map__status {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  background: #f5f5f5;
  color: #1f1f1f;
}

.arcgis-map__status--error {
  color: #b42318;
}

.arcgis-map__overlay {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgb(245 245 245 / 75%);
  color: #1f1f1f;
  pointer-events: none;
}

.arcgis-map__warning {
  position: absolute;
  top: 1rem;
  right: 1rem;
  max-width: 24rem;
  padding: 0.75rem 1rem;
  background: rgb(255 244 206 / 95%);
  border: 1px solid #f2c94c;
  border-radius: 0.5rem;
  color: #7a4f01;
  font-size: 0.875rem;
  line-height: 1.4;
}

.arcgis-map__mission {
  position: absolute;
  z-index: 1;
  bottom: 1rem;
  left: 1rem;
}

.arcgis-map__ndvi-legend {
  position: absolute;
  z-index: 1;
  right: 1rem;
  bottom: 1rem;
}

.arcgis-map__sigpac-legend {
  position: absolute;
  z-index: 1;
  right: 1rem;
  bottom: 8.2rem;
}

@media (max-width: 40rem) {
  .arcgis-map__ndvi-legend { right: .5rem; bottom: .5rem; }
  .arcgis-map__sigpac-legend { right: .5rem; bottom: 7.7rem; }
  .arcgis-map__mission { bottom: .5rem; left: .5rem; }
}
</style>
