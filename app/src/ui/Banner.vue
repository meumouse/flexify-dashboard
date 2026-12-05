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
      'fd:flex fd:items-start fd:gap-3 fd:rounded-2xl fd:border fd:px-4 fd:py-3 fd:@xl:items-center',
      tone === 'success' ? 'fd:border-(--fd-ui-notice-success-border) fd:bg-(--fd-ui-notice-success-bg)' : tone === 'warning' ? 'fd:border-(--fd-ui-notice-warning-border) fd:bg-(--fd-ui-notice-warning-bg)' : 'fd:border-(--fd-ui-notice-info-border) fd:bg-(--fd-ui-notice-info-bg)',
    ]"
    data-fd-component="banner"
  >
    <Icon :icon="icons[tone]" :size="20" :class="['fd:mt-0.5 fd:shrink-0 fd:@xl:mt-0', tone === 'success' ? 'fd:text-ui-success' : tone === 'warning' ? 'fd:text-ui-warning' : 'fd:text-ui-info']" />
    <div class="fd:flex fd:min-w-0 fd:flex-1 fd:flex-col fd:gap-2 fd:@xl:flex-row fd:@xl:items-center fd:@xl:justify-between">
      <p class="fd:whitespace-pre-line fd:text-theme-sm fd:text-ui-text">{{ text }}</p>
      <div v-if="actionLabel && actionUrl"><Button :href="actionUrl" size="sm" variant="outline">{{ actionLabel }}</Button></div>
    </div>
    <IconButton v-if="dismissible" icon="x" size="sm" :label="__('Dismiss')" class="fd:-my-1 fd:shrink-0" @click="$emit('dismiss')" />
  </div>
</template>
