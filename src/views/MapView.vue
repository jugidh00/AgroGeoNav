<script setup lang="ts">
import ArcgisMap from '../components/map/ArcgisMap.vue';
</script>

<template>
  <main class="map-view">
    <ArcgisMap />
  </main>
</template>

<style scoped>
.map-view {
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
}
</style>
