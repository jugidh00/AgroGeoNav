<script setup lang="ts">
import { NDVI_LEGEND_TICKS, ndviLegendGradient } from '../../config/ndviStyles';
</script>

<template>
  <aside class="ndvi-legend" aria-label="Leyenda NDVI Sentinel-2">
    <p class="ndvi-legend__title">NDVI · Sentinel-2</p>
    <div class="ndvi-legend__labels"><span>Menor NDVI</span><span>Mayor NDVI</span></div>
    <div class="ndvi-legend__ramp" aria-hidden="true"></div>
    <div class="ndvi-legend__scale" aria-label="Escala NDVI de menos uno a uno">
      <span v-for="tick in NDVI_LEGEND_TICKS" :key="tick">{{ tick }}</span>
    </div>
    <p class="ndvi-legend__resolution">Resolución Sentinel-2: 10 m</p>
  </aside>
</template>

<style scoped>
.ndvi-legend { width: 16rem; padding: .65rem .75rem; color: #374151; background: rgb(255 255 255 / 86%); border: 1px solid rgb(209 213 219 / 85%); border-radius: .625rem; box-shadow: 0 .15rem .6rem rgb(15 23 42 / 12%); font-size: .72rem; }
p { margin: 0; }
.ndvi-legend__title { color: #1f2937; font-size: .8rem; font-weight: 700; }
.ndvi-legend__labels, .ndvi-legend__scale { display: flex; justify-content: space-between; gap: .25rem; }
.ndvi-legend__labels { margin-top: .45rem; color: #4b5563; }
.ndvi-legend__ramp { height: .55rem; margin-top: .28rem; border: 1px solid rgb(22 101 52 / 30%); border-radius: 999px; background: v-bind(ndviLegendGradient); }
.ndvi-legend__scale { margin-top: .22rem; color: #6b7280; }
.ndvi-legend__resolution { margin-top: .48rem; color: #6b7280; }
</style>
