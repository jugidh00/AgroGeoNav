<script setup lang="ts">
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue';

import { useArcgisMap } from '../../composables/useArcgisMap';
import MissionAreaPanel from './MissionAreaPanel.vue';
import NdviLegend from './NdviLegend.vue';
import NdviVisibilityControl from './NdviVisibilityControl.vue';
import RouteLegend from './RouteLegend.vue';
import SigpacLegend from './SigpacLegend.vue';
import LanguageSelector from './LanguageSelector.vue';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

const {
  mapContainer,
  view,
  loading,
  basemapWarning,
  error,
  selectedMissionAreas,
  ndviVisible,
  routeFileName,
  routeLoading,
  routeError,
  routeContainmentStatus,
  routeHasWorkingPolygon,
  routeVisible,
  routeWaypointsVisible,
  routeWorkingPolygonVisible,
  routeStatistics,
  accessStart,
  accessDestination,
  accessStartPlacementEnabled,
  accessRequestedEntry,
  accessEntryPlacementEnabled,
  accessRoute,
  accessRouteLoading,
  accessRouteError,
  accessRouteNeedsRecalculation,
  coverageConnection,
  coverageConnectionLoading,
  coverageConnectionError,
  manualObstacles,
  manualObstacleDrawingEnabled,
  manualObstacleError,
  initialize,
  destroy,
  removeMissionAreaFromMap,
  clearMissionSelection,
  exportMission,
  exportFieldGeoJSON,
  setNdviVisible,
  loadRoute,
  setRouteVisible,
  setRouteWaypointsVisible,
  setRouteWorkingPolygonVisible,
  removeRoute,
  setAccessStartPlacementEnabled,
  clearAccessStart,
  clearAccessDestination,
  setAccessEntryPlacementEnabled,
  clearAccessRequestedEntry,
  calculateAccess,
  connectCoverage,
  removeAccessRoute,
  setManualObstacleDrawingEnabled,
  removeManualObstacle,
  clearManualObstacles,
} = useArcgisMap();

const ndviControlContainer = ref<HTMLDivElement | null>(null);
const languageControlContainer = ref<HTMLDivElement | null>(null);
const hasNdviResults = computed(() =>
  selectedMissionAreas.value.some((missionArea) => missionArea.ndvi.status === 'success'),
);
const exportError = ref<string | null>(null);

async function downloadMission() {
  exportError.value = null;

  try {
    await exportMission();
  } catch (error) {
    console.error('Mission export failed:', error);
    exportError.value = t('mission.exportFailed');
  }
}

async function downloadGeometry() {
  exportError.value = null;

  try {
    await exportFieldGeoJSON();
  } catch (error) {
    console.error('Geometry export failed:', error);
    exportError.value = t('mission.geometryExportFailed');
  }
}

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

  if (languageControlContainer.value) {
    mapView.ui.add(languageControlContainer.value, {
      position: 'top-right',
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
      <div class="arcgis-map__loading-card" role="status">
        <span class="arcgis-map__spinner" aria-hidden="true"></span>
        <span>{{ t('map.loading') }}</span>
      </div>
    </div>

    <div
      v-if="!error && basemapWarning"
      class="arcgis-map__warning"
    >
      {{ basemapWarning }}
    </div>

    <MissionAreaPanel
      v-if="!error"
      class="arcgis-map__mission"
      :mission-areas="selectedMissionAreas"
      :export-error="exportError"
      :route-file-name="routeFileName"
      :route-loading="routeLoading"
      :route-error="routeError"
      :route-containment-status="routeContainmentStatus"
      :route-has-working-polygon="routeHasWorkingPolygon"
      :route-visible="routeVisible"
      :route-waypoints-visible="routeWaypointsVisible"
      :route-working-polygon-visible="routeWorkingPolygonVisible"
      :route-statistics="routeStatistics"
      :access-start-set="Boolean(accessStart)"
      :access-destination="accessDestination"
      :access-start-placement-enabled="accessStartPlacementEnabled"
      :access-requested-entry-set="Boolean(accessRequestedEntry)"
      :access-entry-placement-enabled="accessEntryPlacementEnabled"
      :access-route="accessRoute"
      :access-route-loading="accessRouteLoading"
        :access-route-error="accessRouteError"
       :access-route-needs-recalculation="accessRouteNeedsRecalculation"
       :coverage-connection="coverageConnection"
       :coverage-connection-loading="coverageConnectionLoading"
       :coverage-connection-error="coverageConnectionError"
       :manual-obstacles="manualObstacles"
       :manual-obstacle-drawing-enabled="manualObstacleDrawingEnabled"
       :manual-obstacle-error="manualObstacleError"
      @remove="removeMissionAreaFromMap"
      @clear="clearMissionSelection"
      @download="downloadMission"
      @download-geometry="downloadGeometry"
      @load-route="loadRoute"
      @update-route-visible="setRouteVisible"
      @update-route-waypoints-visible="setRouteWaypointsVisible"
      @update-route-working-polygon-visible="setRouteWorkingPolygonVisible"
      @remove-route="removeRoute"
      @update-access-start-placement-enabled="setAccessStartPlacementEnabled"
      @clear-access-start="clearAccessStart"
      @clear-access-destination="clearAccessDestination"
      @update-access-entry-placement-enabled="setAccessEntryPlacementEnabled"
      @clear-access-requested-entry="clearAccessRequestedEntry"
        @calculate-access="calculateAccess"
        @connect-coverage="connectCoverage"
       @remove-access-route="removeAccessRoute"
       @update-manual-obstacle-drawing-enabled="setManualObstacleDrawingEnabled"
       @remove-manual-obstacle="removeManualObstacle"
       @clear-manual-obstacles="clearManualObstacles"
    />

    <div
      v-if="!error"
      ref="languageControlContainer"
    >
      <LanguageSelector />
    </div>

    <div
      v-if="!error"
      ref="ndviControlContainer"
    >
      <NdviVisibilityControl
        :model-value="ndviVisible"
        @update:model-value="setNdviVisible"
      />
    </div>

    <aside v-if="!error" class="arcgis-map__legend" :aria-label="t('map.legends')">
      <SigpacLegend />
        <RouteLegend v-if="routeFileName" :status="routeContainmentStatus" :has-working-polygon="routeHasWorkingPolygon" :route-visible="routeVisible" :working-polygon-visible="routeWorkingPolygonVisible" />
      <NdviLegend v-if="ndviVisible && hasNdviResults" />
    </aside>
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
  padding: 1.5rem;
  color: var(--app-text);
  background: var(--app-surface-muted);
  text-align: center;
}

.arcgis-map__status--error {
  color: var(--app-danger);
}

.arcgis-map__overlay {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgb(248 250 252 / 68%);
  pointer-events: none;
}

.arcgis-map__warning {
  position: absolute;
  z-index: 2;
  top: 1rem;
  left: 50%;
  transform: translateX(-50%);
  max-width: 24rem;
  padding: .6rem .8rem;
  background: rgb(255 244 206 / 95%);
  border: 1px solid #f2c94c;
  border-radius: var(--app-radius-sm);
  box-shadow: var(--app-shadow-panel);
  color: #7a4f01;
  font-size: 0.875rem;
  line-height: 1.4;
}

.arcgis-map__mission {
  position: absolute;
  z-index: 1;
  inset: 0;
}

.arcgis-map__legend {
  position: absolute;
  z-index: 1;
  right: .875rem;
  bottom: .875rem;
  width: fit-content;
  max-width: min(15rem, calc(100vw - 2rem));
  color: var(--app-text);
  background: rgb(255 255 255 / 92%);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius-md);
  box-shadow: var(--app-shadow-panel);
  backdrop-filter: blur(8px);
}

.arcgis-map__loading-card { display: inline-flex; align-items: center; gap: .6rem; padding: .75rem .9rem; color: var(--app-text); background: rgb(255 255 255 / 94%); border: 1px solid var(--app-border); border-radius: var(--app-radius-md); box-shadow: var(--app-shadow-panel); font-size: .86rem; font-weight: 600; }
.arcgis-map__spinner { width: .95rem; height: .95rem; border: 2px solid #bfdbfe; border-top-color: var(--app-selection); border-radius: 50%; animation: arcgis-map-spin .8s linear infinite; }
@keyframes arcgis-map-spin { to { transform: rotate(360deg); } }

@media (max-width: 40rem) {
  .arcgis-map__warning { width: min(22rem, calc(100vw - 2rem)); }
  .arcgis-map__legend { right: .5rem; bottom: calc(43% + 1rem); max-height: 10.5rem; overflow-y: auto; }
}
</style>
