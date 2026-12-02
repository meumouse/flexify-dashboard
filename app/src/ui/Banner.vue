<script setup lang="ts">
import Button from './Button.vue';
import Icon from '@/ui/icons/Icon.vue';
import IconButton from './IconButton.vue';
import { __ } from '@/core/i18n';

/** A store announcement across the top of the page: icon, text, an optional link and a close button. */
withDefaults(defineProps<{ text: string; tone?: 'info' | 'success' | 'warning'; actionLabel?: string; actionUrl?: string; dismissible?: boolean }>(), {
  tone: 'info',
  actionLabel: '',
  actionUrl: '',
  dismissible: true,
});

defineEmits<{ dismiss: [] }>();

const icons = { info: 'bell-ring', success: 'sparkles', warning: 'alert-triangle' } as const;
</script>

<template>
  <div
    role="status"
    :class="[
      'flex items-start gap-3 rounded-2xl border px-4 py-3 @xl:items-center',
      tone === 'success' ? 'border-(--fd-ui-notice-success-border) bg-(--fd-ui-notice-success-bg)' : tone === 'warning' ? 'border-(--fd-ui-notice-warning-border) bg-(--fd-ui-notice-warning-bg)' : 'border-(--fd-ui-notice-info-border) bg-(--fd-ui-notice-info-bg)',
    ]"
    data-fd-component="banner"
  >
    <Icon :icon="icons[tone]" :size="20" :class="['mt-0.5 shrink-0 @xl:mt-0', tone === 'success' ? 'text-ui-success' : tone === 'warning' ? 'text-ui-warning' : 'text-ui-info']" />
    <div class="flex min-w-0 flex-1 flex-col gap-2 @xl:flex-row @xl:items-center @xl:justify-between">
      <p class="whitespace-pre-line text-theme-sm text-ui-text">{{ text }}</p>
      <div v-if="actionLabel && actionUrl"><Button :href="actionUrl" size="sm" variant="outline">{{ actionLabel }}</Button></div>
    </div>
    <IconButton v-if="dismissible" icon="x" size="sm" :label="__('Dismiss')" class="-my-1 shrink-0" @click="$emit('dismiss')" />
  </div>
</template>
