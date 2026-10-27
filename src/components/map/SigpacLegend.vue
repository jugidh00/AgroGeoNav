<script setup lang="ts">
import { ref } from 'vue';

import {
  sigpacDefaultUseStyle,
  sigpacOutlineStyle,
  sigpacUseStyles,
} from '../../config/sigpacUseStyles';
import { useI18n } from 'vue-i18n';

const isOpen = ref(false);
const { t } = useI18n();

</script>

<template>
  <section class="sigpac-legend" :aria-label="t('sigpac.legend')">
    <button
      class="sigpac-legend__toggle"
      type="button"
      :aria-expanded="isOpen"
      @click="isOpen = !isOpen"
    >
        <span>SIGPAC</span>
      <span aria-hidden="true">{{ isOpen ? '▴' : '▾' }}</span>
    </button>
    <ul v-if="isOpen" class="sigpac-legend__list">
      <li v-for="use in sigpacUseStyles" :key="use.value">
        <span class="sigpac-legend__swatch" :style="{ backgroundColor: use.color }"></span>
        <span>{{ use.label }}</span>
      </li>
      <li>
        <span class="sigpac-legend__swatch" :style="{ backgroundColor: sigpacDefaultUseStyle.color }"></span>
        <span>{{ sigpacDefaultUseStyle.label }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.sigpac-legend { color: var(--app-text); font-size: .78rem; }
.sigpac-legend__toggle { display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 1rem; padding: .5rem .65rem; color: inherit; background: transparent; border: 0; cursor: pointer; font: 700 inherit; text-align: left; }
.sigpac-legend__toggle:hover { background: var(--app-surface-muted); }
.sigpac-legend__toggle:focus-visible { outline: 2px solid var(--app-selection); outline-offset: -2px; }
.sigpac-legend__list { display: grid; gap: .3rem; margin: 0; padding: .05rem .65rem .6rem; list-style: none; }
.sigpac-legend__list li { display: flex; align-items: center; gap: .45rem; }
.sigpac-legend__swatch { width: .9rem; height: .9rem; border: 1px solid v-bind('sigpacOutlineStyle.color'); border-radius: .15rem; }
</style>
