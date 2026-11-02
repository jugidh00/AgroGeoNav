<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import type { MissionArea } from '../../types/MissionArea';
import type { RouteStatistics } from '../../services/routes/parseGeoZigZagRouteGeoJSON';
import type { AccessRoute } from '../../services/routes/accessRouteApi';
import type { ManualObstacle } from '../../types/ManualObstacle';
import MissionAreaCard from './MissionAreaCard.vue';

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
  coverageConnection: { distanceM: number; exteriorPending: boolean } | null;
  coverageConnectionLoading: boolean;
  coverageConnectionError: string | null;
  manualObstacles: ManualObstacle[];
  manualObstacleDrawingEnabled: boolean;
  manualObstacleError: string | null;
}>();

const emit = defineEmits<{
  remove: [id: string]; clear: []; download: []; downloadGeometry: []; loadRoute: [file: File];
  updateRouteVisible: [visible: boolean]; updateRouteWaypointsVisible: [visible: boolean];
  updateRouteWorkingPolygonVisible: [visible: boolean]; removeRoute: [];
  updateAccessStartPlacementEnabled: [enabled: boolean]; clearAccessStart: []; clearAccessDestination: [];
  updateAccessEntryPlacementEnabled: [enabled: boolean]; clearAccessRequestedEntry: []; calculateAccess: [];
  removeAccessRoute: []; updateManualObstacleDrawingEnabled: [enabled: boolean]; removeManualObstacle: [id: string];
  clearManualObstacles: [];
  connectCoverage: [];
}>();

const isOpen = ref(false);
const routeInput = ref<HTMLInputElement | null>(null);
const hasLoadingNdvi = computed(() => props.missionAreas.some((area) => area.ndvi.status === 'loading'));
const isDownloadDisabled = computed(() => props.missionAreas.length === 0 || hasLoadingNdvi.value);
const downloadBlockedMessage = computed(() => hasLoadingNdvi.value ? t('mission.waitForNdvi') : undefined);
const canCalculateAccess = computed(() => props.accessStartSet && Boolean(props.accessDestination) && !props.accessRouteLoading);
const canConnectCoverage = computed(() => Boolean(props.accessRoute) && Boolean(props.routeFileName) && !props.coverageConnectionLoading && !props.accessRouteNeedsRecalculation);

function openRoutePicker() { routeInput.value?.click(); }
function formatNumber(value: number, maximumFractionDigits = 0) {
  return new Intl.NumberFormat(locale.value, { maximumFractionDigits }).format(value);
}
function eventChecked(event: Event): boolean { return (event.target as HTMLInputElement).checked; }
function handleRouteFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const [file] = Array.from(input.files ?? []);
  if (file) emit('loadRoute', file);
  input.value = '';
}
function toggleAccessStartPlacement() { emit('updateAccessStartPlacementEnabled', !props.accessStartPlacementEnabled); }
function toggleAccessEntryPlacement() { emit('updateAccessEntryPlacementEnabled', !props.accessEntryPlacementEnabled); }
function toggleManualObstacleDrawing() { emit('updateManualObstacleDrawingEnabled', !props.manualObstacleDrawingEnabled); }
</script>

<template>
  <div class="mission-area-panel">
    <button v-if="!isOpen" class="mission-area-panel__tab" type="button" :aria-expanded="isOpen" aria-controls="mission-area-drawer" :aria-label="t('mission.expand')" @click="isOpen = true">
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 6.5 9 4l6 2.5L20 4v13.5L15 20l-6-2.5-5 2.5V6.5Zm5-2.5v13.5m6-11v13.5" /></svg>
      <span>{{ t('mission.title') }}</span><b>{{ missionAreas.length }}</b>
    </button>

    <aside id="mission-area-drawer" class="mission-area-panel__drawer" :class="{ 'mission-area-panel__drawer--open': isOpen }" :aria-hidden="!isOpen" :aria-label="t('mission.title')">
      <header class="mission-area-panel__header">
        <div class="mission-area-panel__heading">
          <span class="mission-area-panel__heading-icon"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 6.5 9 4l6 2.5L20 4v13.5L15 20l-6-2.5-5 2.5V6.5Zm5-2.5v13.5m6-11v13.5" /></svg></span>
          <h2>{{ t('mission.title') }}</h2>
          <span class="mission-area-panel__count" :aria-label="t('mission.selectedCount', { count: missionAreas.length })">{{ missionAreas.length }}</span>
        </div>
        <button class="mission-area-panel__icon-button" type="button" :aria-expanded="isOpen" :aria-label="t('mission.collapse')" :title="t('mission.collapse')" @click="isOpen = false">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6" /></svg>
        </button>
      </header>

      <div class="mission-area-panel__scroll">
        <section class="mission-area-panel__mission" :aria-label="t('mission.title')">
          <p v-if="missionAreas.length === 0" class="mission-area-panel__empty">{{ t('mission.empty') }}</p>
          <ul v-else class="mission-area-panel__list">
            <li v-for="missionArea in missionAreas" :key="missionArea.id"><MissionAreaCard :mission-area="missionArea" @remove="emit('remove', $event)" /></li>
          </ul>
        </section>

        <section class="mission-area-panel__coverage-section" :aria-label="t('coverage.controls')">
          <input ref="routeInput" class="mission-area-panel__route-input" type="file" accept=".geojson,.json,application/geo+json,application/json" @change="handleRouteFileChange">
          <button class="panel-button panel-button--secondary panel-button--wide" type="button" :disabled="routeLoading" @click="openRoutePicker">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 16V3m0 0L7.5 7.5M12 3l4.5 4.5M5 14v5h14v-5" /></svg>{{ t('coverage.load') }}
          </button>
          <p v-if="routeLoading" class="panel-status" role="status">{{ t('coverage.loading') }}</p>
          <p v-else-if="routeContainmentStatus === 'outside'" class="panel-status panel-status--danger">{{ t('coverage.outside', { filename: routeFileName }) }}</p>
          <p v-else-if="routeContainmentStatus === 'contained'" class="panel-status">{{ t('coverage.contained', { filename: routeFileName }) }}</p>
          <p v-else-if="routeFileName" class="panel-status">{{ t('coverage.loaded', { filename: routeFileName }) }}</p>
          <p v-if="routeError" class="panel-alert" role="alert">{{ routeError }}</p>
          <div v-if="routeFileName" class="mission-area-panel__coverage-card">
            <div class="mission-area-panel__section-title"><h3>{{ t('coverage.controls') }}</h3><button class="mission-area-panel__text-button" type="button" @click="emit('removeRoute')">{{ t('coverage.remove') }}</button></div>
            <label class="mission-area-panel__toggle"><input type="checkbox" :checked="routeVisible" @change="emit('updateRouteVisible', eventChecked($event))"><span></span>{{ t('coverage.showPath') }}</label>
            <label class="mission-area-panel__toggle"><input type="checkbox" :checked="routeWaypointsVisible" @change="emit('updateRouteWaypointsVisible', eventChecked($event))"><span></span>{{ t('coverage.showWaypoints') }}</label>
            <label v-if="routeHasWorkingPolygon" class="mission-area-panel__toggle"><input type="checkbox" :checked="routeWorkingPolygonVisible" @change="emit('updateRouteWorkingPolygonVisible', eventChecked($event))"><span></span>{{ t('coverage.showWorkingPolygon') }}</label>
            <dl v-if="routeStatistics" class="mission-area-panel__statistics"><dt>{{ t('coverage.waypointCount') }}</dt><dd>{{ formatNumber(routeStatistics.waypointCount) }}</dd><dt>{{ t('coverage.distance') }}</dt><dd>{{ formatNumber(routeStatistics.distanceM, 2) }} m <small v-if="routeStatistics.distanceApproximate">({{ t('coverage.approximate') }})</small></dd></dl>
          </div>
        </section>

        <section class="mission-area-panel__routes card" :aria-label="t('access.controls')">
          <div class="mission-area-panel__route-heading"><span class="mission-area-panel__route-icon"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="6" cy="17" r="2" /><circle cx="18" cy="7" r="2" /><path d="M7.5 15.5 16.5 8.5M8 7h5a3 3 0 0 1 3 3v1" /></svg></span><div><h3>{{ t('access.controls') }}</h3><p>{{ t('access.subtitle') }}</p></div></div>
          <div class="mission-area-panel__route-stops">
            <div class="mission-area-panel__route-stop"><span class="mission-area-panel__stop-icon mission-area-panel__stop-icon--start"><i></i></span><div><strong>{{ t('access.startLabel') }}</strong><p>{{ accessStartSet ? t('access.startSet') : t('access.startMissing') }}</p></div></div>
            <div class="mission-area-panel__route-stop"><span class="mission-area-panel__stop-icon mission-area-panel__stop-icon--destination"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 21V4m0 1h11l-2 4 2 4H6" /></svg></span><div><strong>{{ t('access.destinationLabel') }}</strong><p>{{ accessDestination ? t('access.destinationSet', { reference: accessDestination.recinto ?? accessDestination.sigpacReference }) : t('access.destinationMissing') }}</p></div></div>
          </div>
          <p class="mission-area-panel__route-help">{{ t('access.destinationHelp') }}</p>
           <div class="mission-area-panel__route-actions">
            <button class="panel-button panel-button--secondary" type="button" :aria-pressed="accessStartPlacementEnabled" @click="toggleAccessStartPlacement"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 21s6-5.1 6-11a6 6 0 1 0-12 0c0 5.9 6 11 6 11Z" /><circle cx="12" cy="10" r="2" /></svg>{{ accessStartPlacementEnabled ? t('access.cancelStart') : t('access.placeStart') }}</button>
            <button class="panel-button panel-button--primary" type="button" :disabled="!canCalculateAccess" @click="emit('calculateAccess')"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 17h5l3-10 3 10h5M4 7h4m8 0h4" /></svg>{{ accessRouteLoading ? t('access.calculating') : t('access.calculate') }}</button>
             <button class="panel-button panel-button--secondary" type="button" :disabled="!canCalculateAccess" :aria-pressed="accessEntryPlacementEnabled" @click="toggleAccessEntryPlacement"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h10M4 17h16M16 4v6m-8 4v6" /></svg>{{ accessEntryPlacementEnabled ? t('access.cancelEntry') : t('access.correctEntry') }}</button>
             <button class="panel-button panel-button--primary" type="button" :disabled="!canConnectCoverage" @click="emit('connectCoverage')">{{ coverageConnectionLoading ? t('connection.connecting') : t('connection.connect') }}</button>
          </div>
          <div class="mission-area-panel__route-clear-actions" v-if="accessStartSet || accessDestination || accessRequestedEntrySet || accessRoute"><button v-if="accessStartSet" type="button" @click="emit('clearAccessStart')">{{ t('access.clearStart') }}</button><button v-if="accessDestination" type="button" @click="emit('clearAccessDestination')">{{ t('access.clearDestination') }}</button><button v-if="accessRequestedEntrySet" type="button" @click="emit('clearAccessRequestedEntry')">{{ t('access.clearCorrection') }}</button><button v-if="accessRoute" type="button" @click="emit('removeAccessRoute')">{{ t('access.removeRoute') }}</button></div>
          <p v-if="accessRouteError" class="panel-alert" role="alert">{{ accessRouteError }}</p>
          <p v-if="accessRouteNeedsRecalculation" class="panel-status panel-status--warning" role="status">{{ t('access.recalculationNeeded') }}</p>

          <div class="mission-area-panel__obstacles">
            <div class="mission-area-panel__obstacle-heading"><span><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="m9 9 6 6m0-6-6 6" /></svg></span><h4>{{ t('obstacles.title') }}</h4><b>{{ manualObstacles.length }}</b></div>
            <p>{{ t('obstacles.instruction') }}</p><p class="mission-area-panel__obstacle-limitation">{{ t('obstacles.limitation') }}</p>
            <p v-if="manualObstacleError" class="panel-alert" role="alert">{{ manualObstacleError }}</p>
            <div class="mission-area-panel__obstacle-actions"><button class="panel-button panel-button--danger" type="button" :aria-pressed="manualObstacleDrawingEnabled" @click="toggleManualObstacleDrawing"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>{{ manualObstacleDrawingEnabled ? t('obstacles.cancelDraw') : t('obstacles.draw') }}</button><button class="panel-button panel-button--quiet" type="button" :disabled="manualObstacles.length === 0" @click="emit('clearManualObstacles')"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16m-10 4v6m4-6v6M9 7l1-2h4l1 2m-9 0 1 13h10l1-13" /></svg>{{ t('obstacles.clear') }}</button></div>
            <p v-if="manualObstacles.length === 0" class="mission-area-panel__obstacle-empty">{{ t('obstacles.empty') }}</p>
            <ul v-else class="mission-area-panel__obstacle-list"><li v-for="(obstacle, index) in manualObstacles" :key="obstacle.id"><span class="mission-area-panel__obstacle-mark">×</span><span>{{ t('obstacles.item', { count: index + 1 }) }} <small>{{ t('obstacles.area', { area: formatNumber(obstacle.areaM2, 1) }) }}</small></span><button type="button" :aria-label="t('obstacles.remove')" :title="t('obstacles.remove')" @click="emit('removeManualObstacle', obstacle.id)"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16m-10 4v6m4-6v6M9 7l1-2h4l1 2m-9 0 1 13h10l1-13" /></svg></button></li></ul>
          </div>

          <div v-if="accessRoute && !accessRouteNeedsRecalculation" class="mission-area-panel__route-summary"><div class="mission-area-panel__summary-heading"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 17h5l3-10 3 10h5" /></svg><strong>{{ t('access.routeCalculated') }}</strong></div><div class="mission-area-panel__summary-values"><div><strong>{{ formatNumber(accessRoute.routeDistanceM, 1) }} m</strong><span>{{ t('access.distanceLabel') }}</span></div><div><strong>{{ formatNumber(accessRoute.remainingSeparationM, 1) }} m</strong><span>{{ t('access.remainingSeparationLabel') }}</span></div></div></div>
           <template v-if="accessRoute && !accessRouteNeedsRecalculation"><p class="mission-area-panel__route-note">{{ accessRoute.source === 'local-osm-graph' ? t('access.sourceLocalOsm') : t('access.sourceOsrm') }}</p><p v-if="accessRoute.alternativesReturned > 0" class="mission-area-panel__route-note">{{ t('access.alternativesEvaluated', { count: formatNumber(accessRoute.alternativesReturned), blocked: formatNumber(accessRoute.alternativesBlockedByObstacles) }) }}</p><p v-if="accessRoute.remainingSeparationBlockedByObstacles" class="panel-alert">{{ t('access.remainingSeparationBlocked') }}</p><p class="mission-area-panel__route-note">{{ t('access.physicalCheck') }}</p></template>
           <p v-if="coverageConnectionError" class="panel-alert">{{ coverageConnectionError }}</p>
           <template v-if="coverageConnection"><p class="panel-status">{{ t('connection.interiorValid', { distance: formatNumber(coverageConnection.distanceM, 1) }) }}</p><p v-if="accessRoute?.remainingSeparationBlockedByObstacles" class="panel-alert">{{ t('connection.exteriorBlocked') }}</p><p v-else class="panel-status panel-status--warning">{{ t('connection.exteriorPending', { distance: accessRoute ? formatNumber(accessRoute.remainingSeparationM, 1) : '0' }) }}</p><p class="mission-area-panel__route-note">{{ t('connection.limitation') }}</p></template>
        </section>

        <section class="mission-area-panel__mission-actions" :aria-label="t('mission.title')"><p v-if="downloadBlockedMessage" id="mission-download-help" class="panel-status">{{ downloadBlockedMessage }}</p><p v-if="exportError" class="panel-alert" role="alert">{{ exportError }}</p><button class="panel-button panel-button--primary panel-button--wide" type="button" :disabled="isDownloadDisabled" :title="downloadBlockedMessage" :aria-describedby="downloadBlockedMessage ? 'mission-download-help' : undefined" @click="emit('download')"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 19h14" /></svg>{{ t('mission.download') }}</button><div><button class="panel-button panel-button--secondary" type="button" :disabled="missionAreas.length === 0" @click="emit('downloadGeometry')"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6zM14 3v5h5" /></svg>{{ t('mission.downloadGeometry') }}</button><button class="panel-button panel-button--danger" type="button" :disabled="missionAreas.length === 0" @click="emit('clear')"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16m-10 4v6m4-6v6M9 7l1-2h4l1 2m-9 0 1 13h10l1-13" /></svg>{{ t('mission.clear') }}</button></div></section>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.mission-area-panel { position: relative; width: 100%; height: 100%; pointer-events: none; }
.mission-area-panel__tab, .panel-button, .mission-area-panel__icon-button, .mission-area-panel__text-button, .mission-area-panel__route-clear-actions button, .mission-area-panel__obstacle-list button { font: inherit; }
.mission-area-panel__tab { position: absolute; top: 9rem; left: 1rem; display: inline-flex; align-items: center; gap: .45rem; height: 2.375rem; padding: 0 .65rem; color: var(--app-text); background: #fff; border: 1px solid var(--app-border); border-radius: 8px; box-shadow: var(--app-shadow-panel); cursor: pointer; font-size: .8rem; font-weight: 700; pointer-events: auto; }
.mission-area-panel__tab svg, .mission-area-panel__heading-icon svg, .mission-area-panel__icon-button svg, .panel-button svg, .mission-area-panel__route-icon svg, .mission-area-panel__stop-icon svg, .mission-area-panel__obstacle-heading svg, .mission-area-panel__summary-heading svg, .mission-area-panel__obstacle-list svg { width: 1.125rem; fill: none; stroke: currentcolor; stroke-linecap: round; stroke-linejoin: round; stroke-width: 1.7; }
.mission-area-panel__tab b, .mission-area-panel__count, .mission-area-panel__obstacle-heading b { display: grid; place-items: center; min-width: 1.4rem; height: 1.4rem; padding: 0 .3rem; color: #1d4ed8; background: #dbeafe; border-radius: 999px; font-size: .7rem; }
.mission-area-panel__drawer { position: absolute; inset: 0 auto 0 0; display: flex; flex-direction: column; width: min(23.75rem, calc(100vw - 1rem)); color: var(--app-text); background: #f8fafc; border-right: 1px solid var(--app-border); box-shadow: var(--app-shadow-panel); opacity: 0; pointer-events: none; transform: translateX(-100%); transition: transform .2s ease, opacity .2s ease, visibility 0s linear .2s; visibility: hidden; }
.mission-area-panel__drawer--open { opacity: 1; pointer-events: auto; transform: translateX(0); transition-delay: 0s; visibility: visible; }
.mission-area-panel__header { display: flex; flex: 0 0 auto; align-items: center; justify-content: space-between; min-height: 3.75rem; padding: 0 1rem; background: #f8fafc; border-bottom: 1px solid var(--app-border); }
.mission-area-panel__heading { display: flex; align-items: center; gap: .5rem; min-width: 0; }.mission-area-panel__heading-icon { color: var(--app-selection); }.mission-area-panel__heading h2 { margin: 0; font-size: .94rem; font-weight: 700; letter-spacing: .05em; }.mission-area-panel__icon-button { display: grid; place-items: center; width: 2.375rem; height: 2.375rem; padding: 0; color: var(--app-text-muted); background: transparent; border: 1px solid transparent; border-radius: 8px; cursor: pointer; }
.mission-area-panel__scroll { display: grid; flex: 1 1 auto; gap: .75rem; min-height: 0; padding: 1rem; overflow-y: auto; overscroll-behavior: contain; }.mission-area-panel__mission { display: grid; gap: .5rem; }.mission-area-panel__empty, .panel-status, .mission-area-panel__route-help, .mission-area-panel__obstacles > p, .mission-area-panel__route-note { margin: 0; color: var(--app-text-muted); font-size: .78rem; line-height: 1.45; }.mission-area-panel__empty { padding: .15rem 0; }.mission-area-panel__list { display: grid; gap: .5rem; margin: 0; padding: 0; list-style: none; }
.mission-area-panel__coverage-section { display: grid; gap: .5rem; }.mission-area-panel__route-input { display: none; }.card, .mission-area-panel__coverage-card { background: #fff; border: 1px solid var(--app-border); border-radius: 12px; box-shadow: 0 1px 2px rgb(15 23 42 / 4%); }.mission-area-panel__coverage-card { display: grid; gap: .5rem; padding: .75rem; }.mission-area-panel__section-title { display: flex; align-items: center; justify-content: space-between; gap: .5rem; }.mission-area-panel__section-title h3 { margin: 0; font-size: .8rem; }.mission-area-panel__text-button, .mission-area-panel__route-clear-actions button { padding: 0; color: var(--app-selection); background: transparent; border: 0; cursor: pointer; font-size: .74rem; font-weight: 600; }.mission-area-panel__toggle { display: flex; align-items: center; gap: .45rem; color: var(--app-text-muted); font-size: .78rem; }.mission-area-panel__toggle input { position: absolute; opacity: 0; }.mission-area-panel__toggle span { width: 1.8rem; height: 1rem; background: #cbd5e1; border-radius: 999px; transition: background .15s; }.mission-area-panel__toggle span::after { display: block; width: .75rem; height: .75rem; margin: .125rem; background: white; border-radius: 50%; content: ''; transition: transform .15s; }.mission-area-panel__toggle input:checked + span { background: var(--app-selection); }.mission-area-panel__toggle input:checked + span::after { transform: translateX(.8rem); }.mission-area-panel__statistics { display: grid; grid-template-columns: 1fr auto; gap: .25rem .75rem; margin: .25rem 0 0; padding-top: .5rem; border-top: 1px solid var(--app-border); color: var(--app-text-muted); font-size: .75rem; }.mission-area-panel__statistics dt, .mission-area-panel__statistics dd { margin: 0; }.mission-area-panel__statistics dd { color: var(--app-text); font-weight: 600; text-align: right; }
.panel-button { display: inline-flex; align-items: center; justify-content: center; gap: .45rem; min-height: 2.375rem; padding: .45rem .7rem; border: 1px solid transparent; border-radius: 8px; cursor: pointer; font-size: .79rem; font-weight: 650; line-height: 1.2; }.panel-button--wide { width: 100%; }.panel-button--primary { color: #fff; background: var(--app-selection); border-color: var(--app-selection); }.panel-button--secondary { color: var(--app-selection); background: #fff; border-color: var(--app-border); }.panel-button--danger { color: #b91c1c; background: #fff; border-color: #fecaca; }.panel-button--quiet { color: var(--app-text-muted); background: #fff; border-color: var(--app-border); }.panel-button:disabled { cursor: not-allowed; opacity: .48; }.panel-button:not(:disabled):hover { filter: brightness(.97); }.panel-button--secondary:not(:disabled):hover, .panel-button--quiet:not(:disabled):hover { background: #f8fafc; }.panel-button--danger:not(:disabled):hover { background: #fef2f2; }
.mission-area-panel__routes { display: grid; gap: .75rem; padding: 1rem; }.mission-area-panel__route-heading { display: flex; gap: .65rem; align-items: center; }.mission-area-panel__route-icon { display: grid; flex: 0 0 auto; place-items: center; width: 2rem; height: 2rem; color: var(--app-selection); background: #dbeafe; border-radius: 8px; }.mission-area-panel__route-heading h3 { margin: 0; font-size: .95rem; }.mission-area-panel__route-heading p { margin: .1rem 0 0; color: var(--app-text-muted); font-size: .76rem; }.mission-area-panel__route-stops { display: grid; gap: .45rem; }.mission-area-panel__route-stop { position: relative; display: grid; grid-template-columns: 2rem 1fr; gap: .55rem; align-items: start; }.mission-area-panel__route-stop:first-child::after { position: absolute; top: 2rem; bottom: -0.55rem; left: .98rem; border-left: 1px dashed #cbd5e1; content: ''; }.mission-area-panel__stop-icon { z-index: 1; display: grid; place-items: center; width: 2rem; height: 2rem; background: #fff; }.mission-area-panel__stop-icon--start { background: #dbeafe; border-radius: 50%; }.mission-area-panel__stop-icon--start i { width: .58rem; height: .58rem; background: var(--app-selection); border-radius: 50%; }.mission-area-panel__stop-icon--destination { color: #334155; }.mission-area-panel__route-stop strong { display: block; padding-top: .05rem; font-size: .8rem; }.mission-area-panel__route-stop p { margin: .1rem 0 0; color: var(--app-text-muted); font-size: .74rem; line-height: 1.35; }.mission-area-panel__route-actions { display: grid; gap: .5rem; }.mission-area-panel__route-clear-actions { display: flex; flex-wrap: wrap; gap: .5rem; }.mission-area-panel__route-help { font-size: .72rem; }.panel-alert { margin: 0; padding: .55rem .65rem; color: #b91c1c; background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; font-size: .75rem; line-height: 1.4; }.panel-status--danger { color: #b91c1c; }.panel-status--warning { color: #a16207; }
.mission-area-panel__obstacles { display: grid; gap: .55rem; padding-top: .9rem; border-top: 1px solid var(--app-border); }.mission-area-panel__obstacle-heading { display: flex; align-items: center; gap: .45rem; }.mission-area-panel__obstacle-heading > span { display: grid; place-items: center; width: 1.5rem; height: 1.5rem; color: var(--app-danger); background: #fee2e2; border-radius: 50%; }.mission-area-panel__obstacle-heading h4 { margin: 0; font-size: .84rem; }.mission-area-panel__obstacle-heading b { margin-left: auto; min-width: 1.3rem; height: 1.3rem; color: #b91c1c; background: #fee2e2; }.mission-area-panel__obstacle-limitation { font-size: .7rem !important; }.mission-area-panel__obstacle-actions { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .5rem; }.mission-area-panel__obstacle-empty { font-size: .74rem !important; }.mission-area-panel__obstacle-list { display: grid; margin: 0; padding: 0; list-style: none; }.mission-area-panel__obstacle-list li { display: grid; grid-template-columns: 1.25rem 1fr 2rem; gap: .35rem; align-items: center; min-height: 2.25rem; border-top: 1px solid #eef2f7; color: var(--app-text); font-size: .75rem; }.mission-area-panel__obstacle-list small { display: block; color: var(--app-text-muted); }.mission-area-panel__obstacle-mark { color: var(--app-danger); font-size: 1.25rem; font-weight: 500; }.mission-area-panel__obstacle-list button { display: grid; place-items: center; width: 2rem; height: 2rem; padding: 0; color: var(--app-text-muted); background: transparent; border: 0; border-radius: 6px; cursor: pointer; }.mission-area-panel__obstacle-list button:hover { color: var(--app-danger); background: #fef2f2; }
.mission-area-panel__route-summary { padding: .75rem; background: #eff6ff; border: 1px solid #dbeafe; border-radius: 8px; }.mission-area-panel__summary-heading { display: flex; align-items: center; gap: .4rem; color: #1d4ed8; font-size: .8rem; }.mission-area-panel__summary-values { display: grid; grid-template-columns: 1fr 1fr; margin-top: .65rem; }.mission-area-panel__summary-values div { display: grid; gap: .15rem; }.mission-area-panel__summary-values div + div { padding-left: .7rem; border-left: 1px solid #bfdbfe; }.mission-area-panel__summary-values strong { font-size: .9rem; }.mission-area-panel__summary-values span { color: #64748b; font-size: .68rem; }.mission-area-panel__route-note { font-size: .7rem; }
.mission-area-panel__mission-actions { display: grid; gap: .5rem; }.mission-area-panel__mission-actions > div { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; }.mission-area-panel__mission-actions > div .panel-button { min-width: 0; padding-inline: .45rem; font-size: .72rem; }
.mission-area-panel__tab:focus-visible, .mission-area-panel__icon-button:focus-visible, .panel-button:focus-visible, .mission-area-panel__text-button:focus-visible, .mission-area-panel__route-clear-actions button:focus-visible, .mission-area-panel__obstacle-list button:focus-visible, .mission-area-panel__toggle input:focus-visible + span { outline: 2px solid var(--app-selection); outline-offset: 2px; }
@media (max-width: 30rem) { .mission-area-panel__drawer { width: calc(100vw - .5rem); }.mission-area-panel__scroll { padding: .75rem; }.mission-area-panel__header { padding-inline: .75rem; }.mission-area-panel__obstacle-actions { grid-template-columns: 1fr; }.mission-area-panel__mission-actions > div { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .mission-area-panel__drawer { transition: none; } }
</style>
