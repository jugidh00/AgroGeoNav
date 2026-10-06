<script setup lang="ts">
import { ref } from 'vue';

import { sigpacUseStyles } from '../../config/sigpacUseStyles';

const isOpen = ref(false);

function colorToCss(color: readonly number[]) {
  return `rgb(${color[0]} ${color[1]} ${color[2]} / ${color[3] ?? 1})`;
}
</script>

<template>
  <aside class="sigpac-legend" aria-label="Leyenda SIGPAC">
    <button
      class="sigpac-legend__toggle"
      type="button"
      :aria-expanded="isOpen"
      @click="isOpen = !isOpen"
    >
      <span>Leyenda SIGPAC</span>
      <span aria-hidden="true">{{ isOpen ? '▴' : '▾' }}</span>
    </button>
    <ul v-if="isOpen" class="sigpac-legend__list">
      <li v-for="use in sigpacUseStyles" :key="use.value">
        <span class="sigpac-legend__swatch" :style="{ backgroundColor: colorToCss(use.color) }"></span>
        <span>{{ use.label }}</span>
      </li>
      <li>
        <span class="sigpac-legend__swatch" style="background-color: rgb(180 180 180 / 40%)"></span>
        <span>Otros usos</span>
      </li>
    </ul>
  </aside>
</template>

<style scoped>
.sigpac-legend { width: max-content; max-width: min(15rem, calc(100vw - 2rem)); background: rgb(255 255 255 / 90%); border: 1px solid rgb(209 213 219 / 88%); border-radius: .625rem; box-shadow: 0 .15rem .6rem rgb(15 23 42 / 12%); color: #374151; font-size: .78rem; }
.sigpac-legend__toggle { display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 1.5rem; padding: .55rem .7rem; color: inherit; background: transparent; border: 0; cursor: pointer; font: 600 inherit; text-align: left; }
.sigpac-legend__toggle:hover { background: rgb(243 244 246 / 80%); }
.sigpac-legend__toggle:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.sigpac-legend__list { display: grid; gap: .35rem; margin: 0; padding: .1rem .7rem .7rem; list-style: none; }
.sigpac-legend__list li { display: flex; align-items: center; gap: .45rem; }
.sigpac-legend__swatch { width: .9rem; height: .9rem; border: 1px solid rgb(60 60 60 / 80%); border-radius: .15rem; }
</style>
