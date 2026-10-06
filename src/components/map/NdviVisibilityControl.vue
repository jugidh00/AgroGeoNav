<script setup lang="ts">
defineProps<{
  modelValue: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [visible: boolean];
}>();
</script>

<template>
  <label class="ndvi-visibility-control">
    <input
      type="checkbox"
      :checked="modelValue"
      @change="emit('update:modelValue', ($event.target as HTMLInputElement).checked)"
    />
    <span>NDVI</span>
  </label>
</template>

<style scoped>
.ndvi-visibility-control { display: inline-flex; align-items: center; gap: .45rem; padding: .5rem .65rem; color: #374151; background: rgb(255 255 255 / 92%); border: 1px solid #d1d5db; border-radius: .5rem; box-shadow: 0 .15rem .6rem rgb(15 23 42 / 12%); cursor: pointer; font-size: .82rem; font-weight: 600; }
input { width: .95rem; height: .95rem; margin: 0; accent-color: #15803d; }
input:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
</style>
