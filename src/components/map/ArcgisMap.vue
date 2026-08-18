<script setup lang="ts">
import { onMounted, onBeforeUnmount } from 'vue';

import { useArcgisMap } from '../../composables/useArcgisMap';

const { mapContainer, loading, basemapWarning, error, initialize, destroy} = useArcgisMap(); 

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
</style>