<script setup lang="ts">
import { computed, ref } from 'vue';

import type { MissionArea } from '../../types/MissionArea';
import type { RouteStatistics } from '../../services/routes/parseGeoZigZagRouteGeoJSON';
import type { AccessRoute } from '../../services/routes/accessRouteApi';
import type { ManualObstacle } from '../../types/ManualObstacle';
import MissionAreaCard from './MissionAreaCard.vue';
import { useI18n } from 'vue-i18n';

const { t, locale } = useI18n();

const props = defineProps<{
  missionAreas: MissionArea[];
  exportError: string | null;
  routeFileName: string | null;
  routeLoading: boolean;
  routeError: string | null;
  routeContainmentStatus: 'legacy' | 'contained' | 'outside';
  routeHasWorkingPolygon: boolean;
  routeVisible: boolean;
  routeWaypointsVisible: boolean;
  routeWorkingPolygonVisible: boolean;
  routeStatistics: RouteStatistics | null;
  accessStartSet: boolean;
  accessDestination: MissionArea | null;
  accessStartPlacementEnabled: boolean;
  accessRequestedEntrySet: boolean;
  accessEntryPlacementEnabled: boolean;
  accessRoute: AccessRoute | null;
  accessRouteLoading: boolean;
  accessRouteError: string | null;
  accessRouteNeedsRecalculation: boolean;
  manualObstacles: ManualObstacle[];
  manualObstacleDrawingEnabled: boolean;
  manualObstacleError: string | null;
}>();

const emit = defineEmits<{
  remove: [id: string];
  clear: [];
  download: [];
  downloadGeometry: [];
  loadRoute: [file: File];
  updateRouteVisible: [visible: boolean];
  updateRouteWaypointsVisible: [visible: boolean];
  updateRouteWorkingPolygonVisible: [visible: boolean];
  removeRoute: [];
  updateAccessStartPlacementEnabled: [enabled: boolean];
  clearAccessStart: [];
  clearAccessDestination: [];
  updateAccessEntryPlacementEnabled: [enabled: boolean];
  clearAccessRequestedEntry: [];
  calculateAccess: [];
  removeAccessRoute: [];
  updateManualObstacleDrawingEnabled: [enabled: boolean];
  removeManualObstacle: [id: string];
  clearManualObstacles: [];
}>();

const isOpen = ref(false);
const routeInput = ref<HTMLInputElement | null>(null);
const hasLoadingNdvi = computed(() =>
  props.missionAreas.some((missionArea) => missionArea.ndvi.status === 'loading'),
);
const isDownloadDisabled = computed(() =>
  props.missionAreas.length === 0 || hasLoadingNdvi.value,
);
const downloadBlockedMessage = computed(() =>
  hasLoadingNdvi.value ? t('mission.waitForNdvi') : undefined,
);

function openRoutePicker() {
  routeInput.value?.click();
}

function formatNumber(value: number, maximumFractionDigits = 0) {
  return new Intl.NumberFormat(locale.value, { maximumFractionDigits }).format(value);
}

function eventChecked(event: Event): boolean {
  return (event.target as HTMLInputElement).checked;
}

function handleRouteFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const [file] = Array.from(input.files ?? []);

  if (file) {
    emit('loadRoute', file);
  }

  input.value = '';
}

function toggleAccessStartPlacement() {
  emit('updateAccessStartPlacementEnabled', !props.accessStartPlacementEnabled);
}

function toggleAccessEntryPlacement() {
  emit('updateAccessEntryPlacementEnabled', !props.accessEntryPlacementEnabled);
}

function toggleManualObstacleDrawing() {
  emit('updateManualObstacleDrawingEnabled', !props.manualObstacleDrawingEnabled);
}
</script>

<template>
  <div class="mission-area-panel">
    <button
      v-if="!isOpen"
      class="mission-area-panel__tab"
      type="button"
      :aria-expanded="isOpen"
      aria-controls="mission-area-drawer"
      :aria-label="t('mission.expand')"
      @click="isOpen = true"
    >
      <span>{{ t('mission.title') }} · {{ missionAreas.length }}</span>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6" /></svg>
    </button>

    <aside
      id="mission-area-drawer"
      class="mission-area-panel__drawer"
      :class="{ 'mission-area-panel__drawer--open': isOpen }"
      :aria-hidden="!isOpen"
      :aria-label="t('mission.title')"
    >
      <header class="mission-area-panel__header">
        <div class="mission-area-panel__heading">
          <h2>{{ t('mission.title') }}</h2>
          <span class="mission-area-panel__count" :aria-label="t('mission.selectedCount', { count: missionAreas.length })">
            {{ missionAreas.length }}
          </span>
        </div>
        <button
          class="mission-area-panel__collapse"
          type="button"
          :aria-expanded="isOpen"
          :aria-label="t('mission.collapse')"
          @click="isOpen = false"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6" /></svg>
        </button>
      </header>

      <div class="mission-area-panel__content">
      <p v-if="missionAreas.length === 0" class="mission-area-panel__empty">
        {{ t('mission.empty') }}
      </p>
      <ul v-else class="mission-area-panel__list">
        <li v-for="missionArea in missionAreas" :key="missionArea.id">
          <MissionAreaCard :mission-area="missionArea" @remove="emit('remove', $event)" />
        </li>
      </ul>
      </div>
      <footer class="mission-area-panel__footer">
        <p
          v-if="downloadBlockedMessage"
          id="mission-download-help"
          class="mission-area-panel__download-help"
        >
          {{ downloadBlockedMessage }}
        </p>
        <p v-if="exportError" class="mission-area-panel__export-error" role="alert">
          {{ exportError }}
        </p>
        <p v-if="routeLoading" class="mission-area-panel__route-status" role="status">
          {{ t('coverage.loading') }}
        </p>
        <p v-else-if="routeContainmentStatus === 'outside'" class="mission-area-panel__route-status mission-area-panel__route-status--outside">
          {{ t('coverage.outside', { filename: routeFileName }) }}
        </p>
        <p v-else-if="routeContainmentStatus === 'contained'" class="mission-area-panel__route-status">
          {{ t('coverage.contained', { filename: routeFileName }) }}
        </p>
        <p v-else-if="routeFileName" class="mission-area-panel__route-status">
          {{ t('coverage.loaded', { filename: routeFileName }) }}
        </p>
        <p v-if="routeError" class="mission-area-panel__export-error" role="alert">
          {{ routeError }}
        </p>
        <input
          ref="routeInput"
          class="mission-area-panel__route-input"
          type="file"
          accept=".geojson,.json,application/geo+json,application/json"
          @change="handleRouteFileChange"
        >
        <button
          class="mission-area-panel__load-route"
          type="button"
          :disabled="routeLoading"
          @click="openRoutePicker"
        >
          {{ t('coverage.load') }}
        </button>
        <section v-if="routeFileName" class="mission-area-panel__coverage" :aria-label="t('coverage.controls')">
          <h3>{{ t('coverage.controls') }}</h3>
          <label><input type="checkbox" :checked="routeVisible" @change="emit('updateRouteVisible', eventChecked($event))"> {{ t('coverage.showPath') }}</label>
          <label><input type="checkbox" :checked="routeWaypointsVisible" @change="emit('updateRouteWaypointsVisible', eventChecked($event))"> {{ t('coverage.showWaypoints') }}</label>
          <label v-if="routeHasWorkingPolygon"><input type="checkbox" :checked="routeWorkingPolygonVisible" @change="emit('updateRouteWorkingPolygonVisible', eventChecked($event))"> {{ t('coverage.showWorkingPolygon') }}</label>
          <div class="mission-area-panel__coverage-actions">
            <button type="button" class="mission-area-panel__clear" @click="emit('removeRoute')">{{ t('coverage.remove') }}</button>
          </div>
          <h3>{{ t('coverage.statistics') }}</h3>
          <dl v-if="routeStatistics" class="mission-area-panel__statistics">
            <dt>{{ t('coverage.waypointCount') }}</dt><dd>{{ formatNumber(routeStatistics.waypointCount) }}</dd>
            <dt>{{ t('coverage.distance') }}</dt><dd>{{ formatNumber(routeStatistics.distanceM, 2) }} m <span v-if="routeStatistics.distanceApproximate">({{ t('coverage.approximate') }})</span></dd>
          </dl>
        </section>
        <section class="mission-area-panel__access" :aria-label="t('access.controls')">
          <h3>{{ t('access.controls') }}</h3>
          <p>{{ accessStartSet ? t('access.startSet') : t('access.startMissing') }}</p>
          <p v-if="accessDestination">{{ t('access.destinationSet', { reference: accessDestination.recinto ?? accessDestination.sigpacReference }) }}</p>
          <p v-else>{{ t('access.destinationMissing') }}</p>
          <p class="mission-area-panel__access-help">{{ t('access.destinationHelp') }}</p>
          <p v-if="accessRouteLoading" role="status">{{ t('access.calculating') }}</p>
           <p v-if="accessRouteError" class="mission-area-panel__export-error" role="alert">{{ accessRouteError }}</p>
           <p v-if="accessRouteNeedsRecalculation" class="mission-area-panel__access-help" role="status">{{ t('access.recalculationNeeded') }}</p>
           <p v-if="accessRoute" class="mission-area-panel__access-result">{{ t('access.routeDistance', { distance: formatNumber(accessRoute.routeDistanceM, 1) }) }}</p>
            <p v-if="accessRoute" class="mission-area-panel__access-result">{{ t('access.remainingSeparation', { distance: formatNumber(accessRoute.remainingSeparationM, 1) }) }}</p>
            <p v-if="accessRoute" class="mission-area-panel__access-help">{{ accessRoute.source === 'local-osm-graph' ? t('access.sourceLocalOsm') : t('access.sourceOsrm') }}</p>
           <p v-if="accessRoute && accessRoute.alternativesReturned > 0" class="mission-area-panel__access-help">{{ t('access.alternativesEvaluated', { count: formatNumber(accessRoute.alternativesReturned), blocked: formatNumber(accessRoute.alternativesBlockedByObstacles) }) }}</p>
           <p v-if="accessRoute?.remainingSeparationBlockedByObstacles" class="mission-area-panel__export-error">{{ t('access.remainingSeparationBlocked') }}</p>
          <p v-if="accessRoute" class="mission-area-panel__access-help">{{ t('access.physicalCheck') }}</p>
          <div class="mission-area-panel__coverage-actions">
            <button type="button" @click="toggleAccessStartPlacement">{{ accessStartPlacementEnabled ? t('access.cancelStart') : t('access.placeStart') }}</button>
            <button v-if="accessStartSet" type="button" class="mission-area-panel__clear" @click="emit('clearAccessStart')">{{ t('access.clearStart') }}</button>
            <button v-if="accessDestination" type="button" class="mission-area-panel__clear" @click="emit('clearAccessDestination')">{{ t('access.clearDestination') }}</button>
            <button type="button" :disabled="!accessStartSet || !accessDestination || accessRouteLoading" @click="emit('calculateAccess')">{{ t('access.calculate') }}</button>
            <button type="button" :disabled="!accessStartSet || !accessDestination || accessRouteLoading" @click="toggleAccessEntryPlacement">{{ accessEntryPlacementEnabled ? t('access.cancelEntry') : t('access.correctEntry') }}</button>
            <button v-if="accessRequestedEntrySet" type="button" class="mission-area-panel__clear" @click="emit('clearAccessRequestedEntry')">{{ t('access.clearCorrection') }}</button>
            <button v-if="accessRoute" type="button" class="mission-area-panel__clear" @click="emit('removeAccessRoute')">{{ t('access.removeRoute') }}</button>
          </div>
        </section>
        <section class="mission-area-panel__obstacles" :aria-label="t('obstacles.title')">
          <h3>{{ t('obstacles.title') }} · {{ manualObstacles.length }}</h3>
          <p>{{ t('obstacles.instruction') }}</p>
          <p class="mission-area-panel__obstacle-limitation">{{ t('obstacles.limitation') }}</p>
          <p v-if="manualObstacleError" class="mission-area-panel__export-error" role="alert">{{ manualObstacleError }}</p>
          <p v-if="manualObstacles.length === 0" class="mission-area-panel__obstacle-empty">{{ t('obstacles.empty') }}</p>
          <ul v-else class="mission-area-panel__obstacle-list">
            <li v-for="(obstacle, index) in manualObstacles" :key="obstacle.id">
              <span>{{ t('obstacles.title') }} {{ index + 1 }}: {{ t('obstacles.area', { area: formatNumber(obstacle.areaM2, 1) }) }}</span>
              <button type="button" class="mission-area-panel__clear" @click="emit('removeManualObstacle', obstacle.id)">{{ t('obstacles.remove') }}</button>
            </li>
          </ul>
          <div class="mission-area-panel__coverage-actions">
            <button type="button" @click="toggleManualObstacleDrawing">{{ manualObstacleDrawingEnabled ? t('obstacles.cancelDraw') : t('obstacles.draw') }}</button>
            <button type="button" class="mission-area-panel__clear" :disabled="manualObstacles.length === 0" @click="emit('clearManualObstacles')">{{ t('obstacles.clear') }}</button>
          </div>
        </section>
        <button
          class="mission-area-panel__download"
          type="button"
          :disabled="isDownloadDisabled"
          :title="downloadBlockedMessage"
          :aria-describedby="downloadBlockedMessage ? 'mission-download-help' : undefined"
          @click="emit('download')"
        >
          {{ t('mission.download') }}
        </button>
        <button
          class="mission-area-panel__download-geometry"
          type="button"
          :disabled="missionAreas.length === 0"
          @click="emit('downloadGeometry')"
        >
          {{ t('mission.downloadGeometry') }}
        </button>
        <button
          class="mission-area-panel__clear"
          type="button"
          :disabled="missionAreas.length === 0"
          @click="emit('clear')"
        >
          {{ t('mission.clear') }}
        </button>
      </footer>
    </aside>
  </div>
</template>

<style scoped>
.mission-area-panel { position: relative; width: 100%; height: 100%; pointer-events: none; }
.mission-area-panel__tab { position: absolute; top: 9rem; left: 1rem; display: inline-flex; align-items: center; gap: .2rem; padding: .42rem .48rem .42rem .55rem; color: var(--app-text); background: rgb(255 255 255 / 94%); border: 1px solid var(--app-border); border-radius: var(--app-radius-sm); box-shadow: var(--app-shadow-panel); cursor: pointer; font: 700 .76rem/1.2 inherit; pointer-events: auto; }
.mission-area-panel__tab:hover { background: var(--app-surface-muted); }
.mission-area-panel__tab:focus-visible, .mission-area-panel__collapse:focus-visible, .mission-area-panel__download:focus-visible, .mission-area-panel__download-geometry:focus-visible, .mission-area-panel__load-route:focus-visible, .mission-area-panel__clear:focus-visible { outline: 2px solid var(--app-selection); outline-offset: 2px; }
.mission-area-panel__tab svg, .mission-area-panel__collapse svg { width: 1rem; fill: none; stroke: currentcolor; stroke-linecap: round; stroke-linejoin: round; stroke-width: 2; }
.mission-area-panel__drawer { position: absolute; top: 0; bottom: 0; left: 0; display: flex; flex-direction: column; width: min(25rem, 90vw); padding: 1rem; color: var(--app-text); background: rgb(255 255 255 / 96%); border-right: 1px solid var(--app-border); box-shadow: var(--app-shadow-panel); opacity: 0; pointer-events: none; transform: translateX(-100%); transition: transform .2s ease, opacity .2s ease, visibility 0s linear .2s; visibility: hidden; }
.mission-area-panel__drawer--open { opacity: 1; pointer-events: auto; transform: translateX(0); transition-delay: 0s; visibility: visible; }
.mission-area-panel__header { display: flex; flex: 0 0 auto; align-items: center; justify-content: space-between; gap: .75rem; padding-bottom: .7rem; border-bottom: 1px solid var(--app-border); }
.mission-area-panel__heading { display: flex; align-items: center; gap: .5rem; min-width: 0; }
h2 { margin: 0; color: var(--app-text); font-size: .78rem; font-weight: 800; letter-spacing: .08em; line-height: 1.3; text-transform: uppercase; }
.mission-area-panel__count { display: grid; place-items: center; min-width: 1.55rem; height: 1.55rem; padding: 0 .35rem; color: var(--app-text-muted); background: var(--app-surface-muted); border: 1px solid var(--app-border); border-radius: 999px; font-size: .76rem; font-weight: 700; }
.mission-area-panel__collapse { display: grid; flex: 0 0 auto; place-items: center; width: 1.75rem; height: 1.75rem; padding: 0; color: var(--app-text-muted); background: transparent; border: 1px solid transparent; border-radius: var(--app-radius-sm); cursor: pointer; }
.mission-area-panel__collapse:hover { color: var(--app-text); background: var(--app-surface-muted); border-color: var(--app-border); }
.mission-area-panel__content { display: flex; flex: 1 1 auto; flex-direction: column; min-height: 0; }
.mission-area-panel__empty { margin: .9rem 0 .1rem; color: var(--app-text-muted); font-size: .82rem; line-height: 1.55; }
.mission-area-panel__list { display: grid; flex: 1 1 auto; gap: .625rem; min-height: 0; margin: .75rem -.15rem 0; padding: 0 .15rem; list-style: none; overflow-y: auto; }
.mission-area-panel__footer { display: grid; flex: 0 0 auto; grid-template-columns: 1fr auto; gap: .5rem; margin-top: .75rem; padding-top: .75rem; border-top: 1px solid var(--app-border); }
.mission-area-panel__download-help, .mission-area-panel__export-error, .mission-area-panel__route-status { grid-column: 1 / -1; margin: 0; font-size: .74rem; line-height: 1.4; }
.mission-area-panel__download-help { color: var(--app-text-muted); }
.mission-area-panel__export-error { color: var(--app-danger); }
.mission-area-panel__route-status { color: var(--app-text-muted); }
.mission-area-panel__route-status--outside { color: #b91c1c; font-weight: 700; }
.mission-area-panel__route-input { display: none; }
.mission-area-panel__download, .mission-area-panel__download-geometry, .mission-area-panel__load-route, .mission-area-panel__clear { padding: .4rem .65rem; border-radius: var(--app-radius-sm); font: 600 .8rem/1.3 inherit; }
.mission-area-panel__download { grid-column: 1 / -1; color: white; background: var(--app-selection); border: 1px solid var(--app-selection); cursor: pointer; }
.mission-area-panel__download:hover:not(:disabled) { filter: brightness(.94); }
.mission-area-panel__download-geometry, .mission-area-panel__load-route { color: var(--app-text); background: var(--app-surface); border: 1px solid var(--app-border); cursor: pointer; }
.mission-area-panel__download-geometry:hover:not(:disabled), .mission-area-panel__load-route:hover:not(:disabled) { background: var(--app-surface-muted); }
.mission-area-panel__clear { color: #991b1b; background: var(--app-surface); border: 1px solid #fecaca; cursor: pointer; }
.mission-area-panel__clear:hover { background: var(--app-danger-surface); border-color: #fca5a5; }
.mission-area-panel__download:disabled, .mission-area-panel__download-geometry:disabled, .mission-area-panel__load-route:disabled, .mission-area-panel__clear:disabled { cursor: not-allowed; opacity: .55; }
.mission-area-panel__coverage, .mission-area-panel__access, .mission-area-panel__obstacles { display: grid; grid-column: 1 / -1; gap: .45rem; padding: .65rem; background: var(--app-surface-muted); border: 1px solid var(--app-border); border-radius: var(--app-radius-sm); font-size: .76rem; }
.mission-area-panel__coverage h3, .mission-area-panel__access h3, .mission-area-panel__obstacles h3 { margin: 0; font-size: .74rem; text-transform: uppercase; letter-spacing: .04em; }
.mission-area-panel__access p, .mission-area-panel__obstacles p { margin: 0; color: var(--app-text-muted); line-height: 1.35; }
.mission-area-panel__access-help { font-size: .72rem; }
.mission-area-panel__access-result { font-weight: 700; }
.mission-area-panel__coverage label { display: flex; gap: .4rem; align-items: center; }
.mission-area-panel__coverage-actions { display: flex; flex-wrap: wrap; gap: .4rem; }
.mission-area-panel__coverage-actions button { padding: .35rem .5rem; color: var(--app-text); background: var(--app-surface); border: 1px solid var(--app-border); border-radius: var(--app-radius-sm); font: inherit; cursor: pointer; }
.mission-area-panel__coverage-actions button:disabled { cursor: not-allowed; opacity: .55; }
.mission-area-panel__statistics { display: grid; grid-template-columns: 1fr auto; gap: .25rem .5rem; margin: 0; }
.mission-area-panel__statistics dt, .mission-area-panel__statistics dd { margin: 0; }
.mission-area-panel__statistics dd { text-align: right; }
.mission-area-panel__obstacle-limitation { font-size: .72rem; }
.mission-area-panel__obstacle-list { display: grid; gap: .35rem; margin: 0; padding: 0; list-style: none; }
.mission-area-panel__obstacle-list li { display: flex; gap: .5rem; align-items: center; justify-content: space-between; }
.mission-area-panel__obstacle-list .mission-area-panel__clear { padding: .25rem .4rem; font-size: .7rem; }
@media (prefers-reduced-motion: reduce) { .mission-area-panel__drawer { transition: none; } }
</style>
