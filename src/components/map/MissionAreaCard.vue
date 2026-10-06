<script setup lang="ts">
import type { MissionArea } from '../../types/MissionArea';

const props = defineProps<{
  missionArea: MissionArea;
  showNdviHelp?: boolean;
}>();

const emit = defineEmits<{
  remove: [id: string];
}>();

function formatSurface(surface: number | null) {
  return surface === null
    ? 'Superficie no disponible'
    : `${surface.toLocaleString('es-ES', { maximumFractionDigits: 4 })} ha`;
}

function formatNdviValue(value: number) {
  return value.toFixed(3);
}

function formatNdviPeriod(start: string, end: string) {
  const dateFormatter = new Intl.DateTimeFormat('es-ES');

  return `${dateFormatter.format(new Date(`${start}T00:00:00`))} — ${dateFormatter.format(new Date(`${end}T00:00:00`))}`;
}

function formatResolution(resolution: [number, number]) {
  return `${resolution[0]} × ${resolution[1]} m`;
}
</script>

<template>
  <article class="mission-area-card">
    <header class="mission-area-card__header">
      <div>
        <h3>Recinto {{ props.missionArea.recinto ?? props.missionArea.sigpacReference }}</h3>
        <p class="mission-area-card__meta">
          {{ props.missionArea.useDescription ?? props.missionArea.use ?? 'Uso no disponible' }} ·
          {{ formatSurface(props.missionArea.surface) }}
        </p>
      </div>
      <button
        class="mission-area-card__remove"
        type="button"
        aria-label="Quitar recinto"
        title="Quitar recinto"
        @click="emit('remove', props.missionArea.id)"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path d="M4 7h16M10 11v6m4-6v6M9 7l1-2h4l1 2m-9 0 1 13h10l1-13" />
        </svg>
      </button>
    </header>

    <section class="mission-area-card__ndvi" aria-label="Datos NDVI">
      <div class="mission-area-card__ndvi-heading">
        <span>NDVI</span>
        <button
          v-if="props.showNdviHelp"
          class="mission-area-card__help"
          type="button"
          aria-label="Información sobre NDVI"
          aria-describedby="ndvi-help"
        >
          i
          <span id="ndvi-help" class="mission-area-card__tooltip" role="tooltip">
            Índice calculado a partir de Sentinel-2 que permite estimar la presencia y el vigor relativo de la vegetación.
          </span>
        </button>
        <span class="mission-area-card__source">Sentinel-2</span>
      </div>

      <p v-if="props.missionArea.ndvi.status === 'idle'" class="mission-area-card__status">
        NDVI pendiente
      </p>

      <p
        v-else-if="props.missionArea.ndvi.status === 'loading'"
        class="mission-area-card__status mission-area-card__status--loading"
        role="status"
      >
        <span class="mission-area-card__spinner" aria-hidden="true"></span>
        Calculando datos Sentinel-2...
      </p>

      <div v-else-if="props.missionArea.ndvi.status === 'error'" class="mission-area-card__error">
        <strong>No se pudo calcular el NDVI</strong>
        <span v-if="props.missionArea.ndvi.error">{{ props.missionArea.ndvi.error }}</span>
      </div>

      <template v-else-if="props.missionArea.ndvi.period && props.missionArea.ndvi.stats && props.missionArea.ndvi.raster">
        <div class="mission-area-card__mean">
          <span>NDVI medio</span>
          <strong>{{ formatNdviValue(props.missionArea.ndvi.stats.mean) }}</strong>
        </div>
        <dl class="mission-area-card__statistics">
          <div>
            <dt>Min</dt>
            <dd>{{ formatNdviValue(props.missionArea.ndvi.stats.min) }}</dd>
          </div>
          <div>
            <dt>Max</dt>
            <dd>{{ formatNdviValue(props.missionArea.ndvi.stats.max) }}</dd>
          </div>
          <div>
            <dt>Mediana</dt>
            <dd>{{ formatNdviValue(props.missionArea.ndvi.stats.median) }}</dd>
          </div>
          <div>
            <dt>Resolución</dt>
            <dd>{{ formatResolution(props.missionArea.ndvi.raster.resolution) }}</dd>
          </div>
        </dl>
        <p class="mission-area-card__period">
          {{ formatNdviPeriod(props.missionArea.ndvi.period.start, props.missionArea.ndvi.period.end) }}
        </p>
      </template>

      <p v-else class="mission-area-card__status">Información NDVI no disponible</p>
    </section>
  </article>
</template>

<style scoped>
.mission-area-card { padding: .875rem; background: rgb(255 255 255 / 88%); border: 1px solid #e5e7eb; border-radius: .625rem; }
.mission-area-card__header { display: flex; justify-content: space-between; gap: .75rem; }
h3, p { margin: 0; }
h3 { color: #1f2937; font-size: .9rem; line-height: 1.35; }
.mission-area-card__meta { margin-top: .2rem; color: #6b7280; font-size: .8rem; line-height: 1.4; }
.mission-area-card__remove { display: grid; flex: 0 0 auto; place-items: center; width: 2rem; height: 2rem; padding: 0; color: #6b7280; background: transparent; border: 1px solid transparent; border-radius: .375rem; cursor: pointer; }
.mission-area-card__remove svg { width: 1rem; fill: none; stroke: currentcolor; stroke-linecap: round; stroke-linejoin: round; stroke-width: 1.8; }
.mission-area-card__remove:hover { color: #b42318; background: #fef2f2; border-color: #fecaca; }
.mission-area-card__remove:focus-visible, .mission-area-card__help:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.mission-area-card__ndvi { margin-top: .75rem; padding-top: .7rem; border-top: 1px solid #edf0ed; }
.mission-area-card__ndvi-heading { display: flex; align-items: center; gap: .35rem; color: #166534; font-size: .78rem; font-weight: 700; letter-spacing: .02em; }
.mission-area-card__source { margin-left: auto; color: #6b7280; font-size: .75rem; font-weight: 500; letter-spacing: 0; }
.mission-area-card__help { position: relative; width: 1rem; height: 1rem; padding: 0; color: #4b5563; background: #f3f4f6; border: 0; border-radius: 50%; cursor: help; font: 700 .68rem/1 serif; }
.mission-area-card__tooltip { position: absolute; z-index: 2; bottom: calc(100% + .4rem); left: -.5rem; display: none; width: 13rem; padding: .5rem .6rem; color: #fff; background: #1f2937; border-radius: .375rem; font: 400 .75rem/1.4 Inter, system-ui, sans-serif; text-align: left; }
.mission-area-card__help:hover .mission-area-card__tooltip, .mission-area-card__help:focus .mission-area-card__tooltip { display: block; }
.mission-area-card__status { margin-top: .65rem; color: #6b7280; font-size: .82rem; }
.mission-area-card__status--loading { display: flex; align-items: center; gap: .45rem; color: #4b5563; }
.mission-area-card__spinner { width: .8rem; height: .8rem; border: 2px solid #bbf7d0; border-top-color: #15803d; border-radius: 50%; animation: spin .8s linear infinite; }
.mission-area-card__error { display: grid; gap: .2rem; margin-top: .65rem; padding: .55rem .65rem; color: #991b1b; background: #fef2f2; border: 1px solid #fecaca; border-radius: .375rem; font-size: .8rem; }
.mission-area-card__error span { color: #7f1d1d; font-size: .74rem; overflow-wrap: anywhere; }
.mission-area-card__mean { display: flex; align-items: baseline; justify-content: space-between; margin-top: .55rem; }
.mission-area-card__mean span { color: #4b5563; font-size: .8rem; }
.mission-area-card__mean strong { color: #166534; font-size: 1.35rem; line-height: 1; }
.mission-area-card__statistics { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .35rem .75rem; margin: .65rem 0 0; }
.mission-area-card__statistics div { display: flex; justify-content: space-between; gap: .35rem; color: #6b7280; font-size: .75rem; }
.mission-area-card__statistics dd { margin: 0; color: #374151; font-weight: 600; text-align: right; }
.mission-area-card__period { margin-top: .7rem; color: #6b7280; font-size: .75rem; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>
