<script setup lang="ts">
import { useI18n } from 'vue-i18n';

defineProps<{
  status: 'legacy' | 'contained' | 'outside';
}>();

const { t } = useI18n();
</script>

<template>
  <section class="route-legend" :aria-label="t('coverage.legend')">
    <p class="route-legend__item"><span class="route-legend__line route-legend__line--route"></span>{{ t('coverage.path') }}</p>
    <p v-if="status === 'outside'" class="route-legend__item"><span class="route-legend__line route-legend__line--outside"></span>{{ t('coverage.outsideSegment') }}</p>
  </section>
</template>

<style scoped>
.route-legend { padding: .5rem .65rem; }
.route-legend__item { display: flex; align-items: center; gap: .45rem; margin: 0; color: var(--app-text); font-size: .74rem; line-height: 1.45; }
.route-legend__item + .route-legend__item { margin-top: .28rem; }
.route-legend__line { display: inline-block; flex: 0 0 1.35rem; height: 3px; border-radius: 999px; }
.route-legend__line--route { background: #f97316; }
.route-legend__line--outside { height: 5px; background: #dc2626; }
</style>
