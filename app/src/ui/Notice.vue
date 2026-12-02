<script setup lang="ts">
import { computed } from 'vue';
import Icon from '@/ui/icons/Icon.vue';
import IconButton from './IconButton.vue';
import { __ } from '@/core/i18n';

export type NoticeTone = 'success' | 'error' | 'info' | 'warning';

const props = withDefaults(defineProps<{ tone?: NoticeTone; title?: string; dismissible?: boolean }>(), { tone: 'info', title: '', dismissible: false });

defineEmits<{ dismiss: [] }>();

const tones: Record<NoticeTone, { classes: string; icon: string; text: string }> = {
  success: { classes: 'bg-(--fd-ui-notice-success-bg) border-(--fd-ui-notice-success-border)', icon: 'check-circle', text: 'text-ui-success' },
  error: { classes: 'bg-(--fd-ui-notice-error-bg) border-(--fd-ui-notice-error-border)', icon: 'x-circle', text: 'text-ui-danger' },
  info: { classes: 'bg-(--fd-ui-notice-info-bg) border-(--fd-ui-notice-info-border)', icon: 'info-circle', text: 'text-ui-info' },
  warning: { classes: 'bg-(--fd-ui-notice-warning-bg) border-(--fd-ui-notice-warning-border)', icon: 'alert-triangle', text: 'text-ui-warning' },
};

const tone = computed(() => tones[props.tone]);
</script>

<template>
  <div
    :class="['flex items-start gap-3 rounded-xl border border-l-4 p-4', tone.classes]"
    :role="props.tone === 'error' ? 'alert' : 'status'"
    data-fd-component="notice"
    :data-fd-variant="props.tone"
  >
    <Icon :icon="tone.icon" :size="20" :class="['mt-0.5', tone.text]" />
    <div class="min-w-0 flex-1 text-theme-sm text-ui-text">
      <p v-if="title" class="font-medium">{{ title }}</p>
      <div :class="title ? 'mt-1 text-ui-muted' : ''"><slot /></div>
    </div>
    <IconButton v-if="dismissible" icon="x" :label="__('Dismiss')" size="sm" class="-m-1" @click="$emit('dismiss')" />
  </div>
</template>
