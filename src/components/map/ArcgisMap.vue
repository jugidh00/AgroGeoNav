<script setup lang="ts">
import { onMounted, onBeforeUnmount } from 'vue';

import { useArcgisMap } from '../../composables/useArcgisMap';

const { mapContainer, loading, error, initialize, destroy} = useArcgisMap(); 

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
            v-if="loading"
            class="arcgis-map__status"
        >
            Cargando mapa...
        </div>

        <div
            v-else-if="error"
            class="arcgis-map__status arcgis-map__status--error"
        >
            {{ error }}
        </div>

        <div
            v-show="!error"
            ref="mapContainer"
            class="arcgis-map__view"
        >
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
</style>