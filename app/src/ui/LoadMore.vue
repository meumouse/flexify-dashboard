<script setup lang="ts">
import Button from './Button.vue';
import { __, sprintf } from '@/core/i18n';

/** "Load more" under a list, with how many items show out of the total. Hidden once all are shown. */
withDefaults(defineProps<{ shown: number; total: number; loading?: boolean; label?: string }>(), { loading: false, label: '' });

defineEmits<{ more: [] }>();
</script>

<template>
  <div v-if="shown < total" class="fd:flex fd:flex-col fd:items-center fd:gap-2 fd:pt-2 fd:@md:flex-row fd:@md:justify-between" data-fd-component="load-more">
    <p class="fd:text-theme-sm fd:text-ui-muted" aria-live="polite">{{ sprintf(__('Showing %1$d of %2$d'), shown, total) }}</p>
    <Button variant="outline" size="sm" :loading="loading" @click="$emit('more')">{{ label || __('Load more') }}</Button>
  </div>
</template>
