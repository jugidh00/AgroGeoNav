<script setup lang="ts">
import type { MissionArea } from '../../types/MissionArea';
import MissionAreaCard from './MissionAreaCard.vue';

defineProps<{
  missionAreas: MissionArea[];
}>();

const emit = defineEmits<{
  remove: [id: string];
  clear: [];
}>();
</script>

<template>
  <aside class="mission-area-panel" aria-label="Zonas de misión">
    <header class="mission-area-panel__header">
      <h2>Zonas de misión</h2>
      <span class="mission-area-panel__count" :aria-label="`${missionAreas.length} recintos seleccionados`">
        {{ missionAreas.length }}
      </span>
    </header>
    <ul class="mission-area-panel__list">
      <li v-for="(missionArea, index) in missionAreas" :key="missionArea.id">
        <MissionAreaCard
          :mission-area="missionArea"
          :show-ndvi-help="index === 0"
          @remove="emit('remove', $event)"
        />
      </li>
    </ul>
    <button class="mission-area-panel__clear" type="button" @click="emit('clear')">
      Limpiar misión
    </button>
  </aside>
</template>

<style scoped>
.mission-area-panel { display: flex; flex-direction: column; width: min(22rem, calc(100vw - 2rem)); max-height: min(36rem, calc(100vh - 2rem)); padding: .875rem; background: rgb(255 255 255 / 93%); border: 1px solid #d1d5db; border-radius: .75rem; box-shadow: 0 .2rem .85rem rgb(15 23 42 / 14%); color: #1f2937; }
.mission-area-panel__header { display: flex; flex: 0 0 auto; align-items: center; justify-content: space-between; gap: .75rem; padding-bottom: .7rem; border-bottom: 1px solid #e5e7eb; }
h2 { margin: 0; font-size: .95rem; line-height: 1.3; }
.mission-area-panel__count { display: grid; place-items: center; min-width: 1.6rem; height: 1.6rem; padding: 0 .35rem; color: #374151; background: #f3f4f6; border-radius: 999px; font-size: .8rem; font-weight: 700; }
.mission-area-panel__list { display: grid; gap: .625rem; min-height: 0; margin: .75rem -.15rem 0; padding: 0 .15rem; list-style: none; overflow-y: auto; }
.mission-area-panel__clear { flex: 0 0 auto; align-self: flex-start; margin-top: .75rem; padding: .4rem .65rem; color: #991b1b; background: #fff; border: 1px solid #fecaca; border-radius: .375rem; cursor: pointer; font: 600 .8rem/1.3 Inter, system-ui, sans-serif; }
.mission-area-panel__clear:hover { background: #fef2f2; border-color: #fca5a5; }
.mission-area-panel__clear:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
@media (max-width: 40rem) { .mission-area-panel { max-height: min(31rem, calc(100vh - 1rem)); } }
</style>
