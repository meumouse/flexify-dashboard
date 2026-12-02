<script setup lang="ts">
import { computed, ref, watch } from 'vue';

const props = withDefaults(defineProps<{ src?: string; name?: string; size?: number }>(), { src: '', name: '', size: 40 });

const failed = ref(false);

watch(
  () => props.src,
  () => (failed.value = false),
);

const initials = computed(() =>
  props.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join(''),
);
</script>

<template>
  <span
    class="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-(--fd-ui-avatar-bg) text-(--fd-ui-avatar-text) font-semibold"
    :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.38)}px` }"
    data-fd-component="avatar"
  >
    <img v-if="src && !failed" :src="src" :alt="name" class="size-full object-cover" @error="failed = true" />
    <span v-else aria-hidden="true">{{ initials }}</span>
  </span>
</template>
