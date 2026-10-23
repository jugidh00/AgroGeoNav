<script setup lang="ts">
import { NDVI_LEGEND_TICKS, ndviLegendGradient } from '../../config/ndviStyles';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
</script>

<template>
  <section class="ndvi-legend" :aria-label="t('ndvi.data')">
    <p class="ndvi-legend__title">NDVI · Sentinel-2</p>
    <div class="ndvi-legend__labels"><span>{{ t('ndvi.lower') }}</span><span>{{ t('ndvi.higher') }}</span></div>
    <div class="ndvi-legend__ramp" aria-hidden="true"></div>
    <div class="ndvi-legend__scale" :aria-label="t('ndvi.scale')">
      <span v-for="tick in NDVI_LEGEND_TICKS" :key="tick">{{ tick }}</span>
    </div>
    <p class="ndvi-legend__resolution">{{ t('ndvi.sentinelResolution', { resolution: 10 }) }}</p>
  </section>
</template>

<style scoped>
.ndvi-legend { box-sizing: border-box; width: 14.25rem; max-width: 100%; padding: .55rem .65rem .65rem; color: var(--app-text-muted); border-top: 1px solid var(--app-border); font-size: .72rem; }
p { margin: 0; }
.ndvi-legend__title { color: var(--app-text); font-size: .8rem; font-weight: 700; }
.ndvi-legend__labels, .ndvi-legend__scale { display: flex; justify-content: space-between; gap: .25rem; }
.ndvi-legend__labels { margin-top: .35rem; color: var(--app-text-muted); }
.ndvi-legend__ramp { height: .55rem; margin-top: .28rem; border: 1px solid rgb(22 101 52 / 30%); border-radius: 999px; background: v-bind(ndviLegendGradient); }
.ndvi-legend__scale, .ndvi-legend__resolution { color: var(--app-text-muted); }
.ndvi-legend__scale { margin-top: .22rem; }
.ndvi-legend__resolution { margin-top: .4rem; }
</style>
