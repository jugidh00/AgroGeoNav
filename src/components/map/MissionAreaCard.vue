<script setup lang="ts">
import type { MissionArea } from '../../types/MissionArea';
import { locale } from '../../i18n';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

const props = defineProps<{
  missionArea: MissionArea;
}>();

const emit = defineEmits<{
  remove: [id: string];
}>();

function formatSurface(surface: number | null) {
  return surface === null
    ? null
    : t('units.hectares', { value: surface.toLocaleString(locale.value, { maximumFractionDigits: 4 }) });
}

function formatSlope(slope: number | null) {
  return slope === null
    ? null
    : t('units.slope', { value: slope.toLocaleString(locale.value, { maximumFractionDigits: 1 }) });
}

function formatAltitude(altitude: number | null) {
  return altitude === null
    ? null
    : t('units.meters', { value: altitude.toLocaleString(locale.value, { maximumFractionDigits: 0 }) });
}

function formatNdviValue(value: number) {
  return value.toLocaleString(locale.value, { minimumFractionDigits: 3, maximumFractionDigits: 3 });
}

function formatAcquisitionDate(value: string) {
  const dateFormatter = new Intl.DateTimeFormat(locale.value);

  return dateFormatter.format(new Date(`${value}T00:00:00`));
}

function formatCloudCover(value: number) {
  return t('units.percent', { value: value.toLocaleString(locale.value, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) });
}

function formatResolution(resolution: [number, number]) {
  return t('units.resolution', { width: resolution[0], height: resolution[1] });
}
</script>

<template>
  <article class="mission-area-card">
    <header class="mission-area-card__header">
      <div class="mission-area-card__identity">
        <span class="mission-area-card__area-icon"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m5 5 6-2 8 4-2 11-8 3-4-7Z" /><path d="m11 3-2 11 8 4" /></svg></span>
        <div>
          <h3>{{ t('mission.area', { reference: props.missionArea.recinto ?? props.missionArea.sigpacReference }) }}</h3>
          <p class="mission-area-card__use">{{ props.missionArea.useDescription ?? props.missionArea.use ?? t('mission.unavailableUse') }}</p>
          <p v-if="formatSurface(props.missionArea.surface) || formatSlope(props.missionArea.slope) || formatAltitude(props.missionArea.altitude)" class="mission-area-card__metrics">
            <span v-if="formatSurface(props.missionArea.surface)">{{ formatSurface(props.missionArea.surface) }}</span>
            <span v-if="formatSlope(props.missionArea.slope)">{{ formatSlope(props.missionArea.slope) }}</span>
            <span v-if="formatAltitude(props.missionArea.altitude)">{{ formatAltitude(props.missionArea.altitude) }}</span>
          </p>
        </div>
      </div>
      <button
        class="mission-area-card__remove"
        type="button"
        :aria-label="t('mission.removeArea')"
        :title="t('mission.removeArea')"
        @click="emit('remove', props.missionArea.id)"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path d="M4 7h16M10 11v6m4-6v6M9 7l1-2h4l1 2m-9 0 1 13h10l1-13" />
        </svg>
      </button>
    </header>

    <section class="mission-area-card__ndvi" :aria-label="t('ndvi.data')">
      <div class="mission-area-card__ndvi-heading">
        <span>NDVI</span>
        <span class="mission-area-card__source">Sentinel-2</span>
      </div>

      <p v-if="props.missionArea.ndvi.status === 'idle'" class="mission-area-card__status">
        <span aria-hidden="true">○</span> {{ t('ndvi.pending') }}
      </p>

      <p
        v-else-if="props.missionArea.ndvi.status === 'loading'"
        class="mission-area-card__status mission-area-card__status--loading"
        role="status"
      >
        <span class="mission-area-card__spinner" aria-hidden="true"></span>
        <span>{{ t('ndvi.processing') }}<br />{{ t('ndvi.calculating') }}</span>
      </p>

      <div v-else-if="props.missionArea.ndvi.status === 'error'" class="mission-area-card__error">
        <strong>{{ t('ndvi.failed') }}</strong>
        <span v-if="props.missionArea.ndvi.error">{{ props.missionArea.ndvi.error }}</span>
      </div>

      <template v-else-if="props.missionArea.ndvi.acquisitionDate && props.missionArea.ndvi.cloudCoverPercent !== undefined && props.missionArea.ndvi.stats && props.missionArea.ndvi.raster">
        <div class="mission-area-card__mean">
          <span>{{ t('ndvi.mean') }}</span>
          <strong>{{ formatNdviValue(props.missionArea.ndvi.stats.mean) }}</strong>
        </div>
        <dl class="mission-area-card__statistics">
          <div>
            <dt>{{ t('ndvi.minimum') }}</dt>
            <dd>{{ formatNdviValue(props.missionArea.ndvi.stats.min) }}</dd>
          </div>
          <div>
            <dt>{{ t('ndvi.maximum') }}</dt>
            <dd>{{ formatNdviValue(props.missionArea.ndvi.stats.max) }}</dd>
          </div>
        </dl>
        <p class="mission-area-card__resolution">
          {{ t('ndvi.resolution') }} <strong>{{ formatResolution(props.missionArea.ndvi.raster.resolution) }}</strong>
        </p>
        <dl class="mission-area-card__acquisition">
          <div>
            <dt>{{ t('ndvi.acquisition') }}</dt>
            <dd>{{ formatAcquisitionDate(props.missionArea.ndvi.acquisitionDate) }}</dd>
          </div>
          <div>
            <dt>{{ t('ndvi.cloudCover') }}</dt>
            <dd>{{ formatCloudCover(props.missionArea.ndvi.cloudCoverPercent) }}</dd>
          </div>
        </dl>
      </template>

      <p v-else class="mission-area-card__status">{{ t('ndvi.unavailable') }}</p>
    </section>
  </article>
</template>

<style scoped>
.mission-area-card { padding: .75rem; background: #fff; border: 1px solid var(--app-border); border-radius: 12px; box-shadow: 0 1px 2px rgb(15 23 42 / 4%); }
.mission-area-card__header { display: flex; justify-content: space-between; gap: .75rem; }
.mission-area-card__identity { display: flex; gap: .55rem; min-width: 0; }
.mission-area-card__area-icon { display: grid; flex: 0 0 auto; place-items: center; width: 1.85rem; height: 1.85rem; color: var(--app-selection); background: #dbeafe; border-radius: 8px; }
.mission-area-card__area-icon svg { width: 1rem; fill: none; stroke: currentcolor; stroke-linecap: round; stroke-linejoin: round; stroke-width: 1.7; }
h3, p { margin: 0; }
h3 { color: var(--app-text); font-size: .76rem; font-weight: 750; letter-spacing: .04em; line-height: 1.35; text-transform: uppercase; }
.mission-area-card__use { margin-top: .12rem; color: var(--app-text); font-size: .82rem; font-weight: 600; line-height: 1.35; }
.mission-area-card__metrics { display: flex; flex-wrap: wrap; gap: .1rem .4rem; margin-top: .32rem; color: var(--app-text-muted); font-size: .76rem; line-height: 1.4; }
.mission-area-card__metrics span:not(:last-child)::after { margin-left: .4rem; color: var(--app-border); content: '·'; }
.mission-area-card__remove { display: grid; flex: 0 0 auto; place-items: center; width: 2rem; height: 2rem; padding: 0; color: var(--app-text-muted); background: transparent; border: 1px solid transparent; border-radius: var(--app-radius-sm); cursor: pointer; }
.mission-area-card__remove svg { width: 1rem; fill: none; stroke: currentcolor; stroke-linecap: round; stroke-linejoin: round; stroke-width: 1.8; }
.mission-area-card__remove:hover { color: var(--app-danger); background: var(--app-danger-surface); border-color: #fecaca; }
.mission-area-card__remove:focus-visible { outline: 2px solid var(--app-selection); outline-offset: 2px; }
.mission-area-card__ndvi { margin-top: .75rem; padding-top: .7rem; border-top: 1px solid #edf0ed; }
.mission-area-card__ndvi-heading { display: flex; align-items: center; gap: .35rem; color: var(--app-ndvi); font-size: .78rem; font-weight: 700; letter-spacing: .02em; }
.mission-area-card__source { margin-left: auto; color: var(--app-text-muted); font-size: .75rem; font-weight: 500; letter-spacing: 0; }
.mission-area-card__status { margin-top: .65rem; color: var(--app-text-muted); font-size: .82rem; }
.mission-area-card__status--loading { display: flex; align-items: center; gap: .45rem; color: var(--app-text-muted); line-height: 1.35; }
.mission-area-card__spinner { width: .8rem; height: .8rem; border: 2px solid #bbf7d0; border-top-color: var(--app-ndvi); border-radius: 50%; animation: spin .8s linear infinite; }
.mission-area-card__error { display: grid; gap: .2rem; margin-top: .65rem; padding: .55rem .65rem; color: #991b1b; background: var(--app-danger-surface); border: 1px solid #fecaca; border-radius: var(--app-radius-sm); font-size: .8rem; }
.mission-area-card__error span { color: #7f1d1d; font-size: .74rem; overflow-wrap: anywhere; }
.mission-area-card__mean { display: flex; align-items: baseline; justify-content: space-between; margin-top: .55rem; }
.mission-area-card__mean span { color: var(--app-text-muted); font-size: .8rem; }
.mission-area-card__mean strong { color: var(--app-ndvi); font-size: 1.5rem; line-height: 1; }
.mission-area-card__statistics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .5rem; margin: .7rem 0 0; }
.mission-area-card__statistics div { color: var(--app-text-muted); font-size: .72rem; }
.mission-area-card__statistics dt { margin-bottom: .12rem; }
.mission-area-card__statistics dd { margin: 0; color: var(--app-text); font-size: .8rem; font-weight: 700; }
.mission-area-card__resolution { margin-top: .65rem; color: var(--app-text-muted); font-size: .74rem; }
.mission-area-card__resolution strong { color: var(--app-text); font-weight: 600; }
.mission-area-card__acquisition { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; margin: .55rem 0 0; }
.mission-area-card__acquisition div { color: var(--app-text-muted); font-size: .72rem; }
.mission-area-card__acquisition dt { margin-bottom: .12rem; }
.mission-area-card__acquisition dd { margin: 0; color: var(--app-text); font-size: .8rem; font-weight: 700; }
@media (max-width: 24rem) { .mission-area-card__statistics { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@keyframes spin { to { transform: rotate(360deg); } }
</style>
