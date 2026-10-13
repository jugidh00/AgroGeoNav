<script setup lang="ts">
import MapView from './views/MapView.vue';
</script>

<template>
  <div class="app-shell">
    <MapView />
  </div>
</template>

<style scoped>
.app-shell {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
}
</style>
