<script setup lang="ts">
import { computed } from 'vue';
import Icon from '@/ui/icons/Icon.vue';
import IconButton from './IconButton.vue';
import { __ } from '@/core/i18n';

export type NoticeTone = 'success' | 'error' | 'info' | 'warning';

const props = withDefaults(
  defineProps<{
    tone?: NoticeTone;
    title?: string;
    dismissible?: boolean;
    /**
     * Drawn like a toast (`--fd-ui-toast-*`): a neutral card where only the icon carries the tone.
     * For a list of messages, where a tinted box each would shout.
     */
    plain?: boolean;
  }>(),
  { tone: 'info', title: '', dismissible: false, plain: false },
);

defineEmits<{ dismiss: [] }>();

/** Static class names only: Tailwind scans the source and can't see classes built at runtime. */
const tones: Record<NoticeTone, { classes: string; icon: string; text: string; plainIcon: string; plainText: string }> = {
  success: { classes: 'fd:bg-(--fd-ui-notice-success-bg) fd:border-(--fd-ui-notice-success-border)', icon: 'check-circle', text: 'fd:text-ui-success', plainIcon: 'check-circle', plainText: 'fd:text-(--fd-ui-toast-success)' },
  error: { classes: 'fd:bg-(--fd-ui-notice-error-bg) fd:border-(--fd-ui-notice-error-border)', icon: 'x-circle', text: 'fd:text-ui-danger', plainIcon: 'alert-circle', plainText: 'fd:text-(--fd-ui-toast-error)' },
  info: { classes: 'fd:bg-(--fd-ui-notice-info-bg) fd:border-(--fd-ui-notice-info-border)', icon: 'info-circle', text: 'fd:text-ui-info', plainIcon: 'info-circle', plainText: 'fd:text-(--fd-ui-toast-info)' },
  warning: { classes: 'fd:bg-(--fd-ui-notice-warning-bg) fd:border-(--fd-ui-notice-warning-border)', icon: 'alert-triangle', text: 'fd:text-ui-warning', plainIcon: 'alert-triangle', plainText: 'fd:text-(--fd-ui-toast-warning)' },
};

const tone = computed(() => tones[props.tone]);
</script>

<template>
  <div
    :class="[
      'fd:flex fd:items-start fd:gap-3 fd:rounded-xl fd:border fd:p-4',
      plain ? 'fd:border-(--fd-ui-card-border) fd:bg-(--fd-ui-toast-bg) fd:text-(--fd-ui-toast-text)' : ['fd:border-l-4', tone.classes],
    ]"
    :role="props.tone === 'error' ? 'alert' : 'status'"
    data-fd-component="notice"
    :data-fd-variant="props.tone"
    :data-fd-plain="plain || undefined"
  >
    <Icon :icon="plain ? tone.plainIcon : tone.icon" :size="20" :class="plain ? ['fd:shrink-0', tone.plainText] : ['fd:mt-0.5', tone.text]" />
    <div :class="['fd:min-w-0 fd:flex-1 fd:text-theme-sm', plain ? 'fd:break-words' : 'fd:text-ui-text']">
      <p v-if="title" :class="plain ? 'fd:font-semibold' : 'fd:font-medium'">{{ title }}</p>
      <div :class="title ? 'fd:mt-1 fd:text-ui-muted' : ''"><slot /></div>
    </div>
    <template v-if="dismissible">
      <!-- The icon alone, as on a toast. The `before` box makes it a 44px touch target. -->
      <button
        v-if="plain"
        type="button"
        class="fd:relative fd:flex fd:size-5 fd:shrink-0 fd:cursor-pointer fd:items-center fd:justify-center fd:rounded-sm fd:border-0 fd:bg-transparent fd:p-0 fd:text-(--fd-ui-color-muted) fd:before:absolute fd:before:-inset-3 fd:hover:text-(--fd-ui-toast-text) fd:focus-visible:text-(--fd-ui-toast-text) fd:focus-visible:outline-2 fd:focus-visible:outline-current"
        :aria-label="__('Dismiss')"
        data-fd-action="notice-dismiss"
        @click="$emit('dismiss')"
      >
        <Icon icon="x" :size="20" />
      </button>
      <IconButton v-else icon="x" :label="__('Dismiss')" size="sm" class="fd:-m-1" @click="$emit('dismiss')" />
    </template>
  </div>
</template>
