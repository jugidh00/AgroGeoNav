<script setup lang="ts">
import { ref } from 'vue';

import type { MissionArea } from '../../types/MissionArea';
import MissionAreaCard from './MissionAreaCard.vue';

defineProps<{
  missionAreas: MissionArea[];
}>();

const emit = defineEmits<{
  remove: [id: string];
  clear: [];
}>();

const isOpen = ref(false);
</script>

<template>
  <div class="mission-area-panel">
    <button
      v-if="!isOpen"
      class="mission-area-panel__tab"
      type="button"
      :aria-expanded="isOpen"
      aria-controls="mission-area-drawer"
      aria-label="Desplegar misión"
      @click="isOpen = true"
    >
      <span>Misión · {{ missionAreas.length }}</span>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6" /></svg>
    </button>

    <aside
      id="mission-area-drawer"
      class="mission-area-panel__drawer"
      :class="{ 'mission-area-panel__drawer--open': isOpen }"
      :aria-hidden="!isOpen"
      aria-label="Misión"
    >
      <header class="mission-area-panel__header">
        <div class="mission-area-panel__heading">
          <h2>Misión</h2>
          <span class="mission-area-panel__count" :aria-label="`${missionAreas.length} recintos seleccionados`">
            {{ missionAreas.length }}
          </span>
        </div>
        <button
          class="mission-area-panel__collapse"
          type="button"
          :aria-expanded="isOpen"
          aria-label="Plegar misión"
          @click="isOpen = false"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6" /></svg>
        </button>
      </header>

      <div class="mission-area-panel__content">
      <p v-if="missionAreas.length === 0" class="mission-area-panel__empty">
        Todavía no hay zonas seleccionadas. Dibuja una zona en el mapa, consulta SIGPAC y añade un recinto a la misión.
      </p>
      <ul v-else class="mission-area-panel__list">
        <li v-for="missionArea in missionAreas" :key="missionArea.id">
          <MissionAreaCard :mission-area="missionArea" @remove="emit('remove', $event)" />
        </li>
      </ul>
      </div>
      <footer v-if="missionAreas.length > 0" class="mission-area-panel__footer">
        <button class="mission-area-panel__clear" type="button" @click="emit('clear')">
          Limpiar misión
        </button>
      </footer>
    </aside>
  </div>
</template>

<style scoped>
.mission-area-panel { position: relative; width: 100%; height: 100%; pointer-events: none; }
.mission-area-panel__tab { position: absolute; top: 9rem; left: 1rem; display: inline-flex; align-items: center; gap: .2rem; padding: .42rem .48rem .42rem .55rem; color: var(--app-text); background: rgb(255 255 255 / 94%); border: 1px solid var(--app-border); border-radius: var(--app-radius-sm); box-shadow: var(--app-shadow-panel); cursor: pointer; font: 700 .76rem/1.2 inherit; pointer-events: auto; }
.mission-area-panel__tab:hover { background: var(--app-surface-muted); }
.mission-area-panel__tab:focus-visible, .mission-area-panel__collapse:focus-visible, .mission-area-panel__clear:focus-visible { outline: 2px solid var(--app-selection); outline-offset: 2px; }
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
.mission-area-panel__footer { flex: 0 0 auto; margin-top: .75rem; padding-top: .75rem; border-top: 1px solid var(--app-border); }
.mission-area-panel__clear { padding: .4rem .65rem; color: #991b1b; background: var(--app-surface); border: 1px solid #fecaca; border-radius: var(--app-radius-sm); cursor: pointer; font: 600 .8rem/1.3 inherit; }
.mission-area-panel__clear:hover { background: var(--app-danger-surface); border-color: #fca5a5; }
@media (prefers-reduced-motion: reduce) { .mission-area-panel__drawer { transition: none; } }
</style>
