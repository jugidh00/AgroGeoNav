<script setup lang="ts">
import { useI18n } from 'vue-i18n';

defineProps<{
  modelValue: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [visible: boolean];
}>();
const { t } = useI18n();
</script>

<template>
  <label class="ndvi-visibility-control">
    <input
      type="checkbox"
      :checked="modelValue"
      :aria-label="t('ndvi.visibility')"
      @change="emit('update:modelValue', ($event.target as HTMLInputElement).checked)"
    />
    <span class="ndvi-visibility-control__label">NDVI</span>
    <span class="ndvi-visibility-control__switch" aria-hidden="true"><span></span></span>
  </label>
</template>

<style scoped>
.ndvi-visibility-control { display: inline-flex; align-items: center; gap: .55rem; padding: .45rem .6rem; color: var(--app-text); background: rgb(255 255 255 / 94%); border: 1px solid var(--app-border); border-radius: var(--app-radius-sm); box-shadow: var(--app-shadow-panel); cursor: pointer; font-size: .82rem; font-weight: 700; }
input { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.ndvi-visibility-control__switch { display: flex; align-items: center; width: 1.85rem; height: 1rem; padding: .12rem; background: #cbd5e1; border-radius: 999px; transition: background-color .15s ease; }
.ndvi-visibility-control__switch span { width: .76rem; height: .76rem; background: #fff; border-radius: 50%; box-shadow: 0 1px 2px rgb(15 23 42 / 22%); transform: translateX(0); transition: transform .15s ease; }
input:checked + .ndvi-visibility-control__label + .ndvi-visibility-control__switch { background: var(--app-ndvi); }
input:checked + .ndvi-visibility-control__label + .ndvi-visibility-control__switch span { transform: translateX(.85rem); }
input:focus-visible + .ndvi-visibility-control__label + .ndvi-visibility-control__switch { outline: 2px solid var(--app-selection); outline-offset: 2px; }
</style>
