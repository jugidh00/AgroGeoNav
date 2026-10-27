<script setup lang="ts">
import { locale, setLocale } from '../../i18n';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
</script>

<template>
  <div class="language-selector" role="group" :aria-label="t('language.label')">
    <button
      type="button"
      :class="{ 'language-selector__option--active': locale === 'es' }"
      :aria-pressed="locale === 'es'"
      @click="setLocale('es')"
    >ES</button>
    <button
      type="button"
      :class="{ 'language-selector__option--active': locale === 'en' }"
      :aria-pressed="locale === 'en'"
      @click="setLocale('en')"
    >EN</button>
  </div>
</template>

<style scoped>
.language-selector { display: inline-flex; gap: .2rem; padding: .25rem; color: var(--app-text); background: rgb(255 255 255 / 94%); border: 1px solid var(--app-border); border-radius: var(--app-radius-sm); box-shadow: var(--app-shadow-panel); }
button { min-width: 2rem; padding: .32rem .4rem; color: var(--app-text-muted); background: transparent; border: 0; border-radius: .2rem; cursor: pointer; font: 800 .72rem/1 inherit; }
button:hover { background: var(--app-surface-muted); color: var(--app-text); }
.language-selector__option--active { color: #166534; background: #dcfce7; }
.language-selector__option--active:hover { color: #166534; background: #dcfce7; }
button:focus-visible { outline: 2px solid var(--app-selection); outline-offset: 2px; }
</style>
