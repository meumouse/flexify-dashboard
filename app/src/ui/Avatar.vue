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
    class="fd:inline-flex fd:shrink-0 fd:items-center fd:justify-center fd:overflow-hidden fd:rounded-full fd:bg-(--fd-ui-avatar-bg) fd:text-(--fd-ui-avatar-text) fd:font-semibold"
    :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.38)}px` }"
    data-fd-component="avatar"
  >
    <img v-if="src && !failed" :src="src" :alt="name" class="fd:size-full fd:object-cover" @error="failed = true" />
    <span v-else aria-hidden="true">{{ initials }}</span>
  </span>
</template>
