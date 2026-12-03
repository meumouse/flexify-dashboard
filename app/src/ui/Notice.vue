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
  success: { classes: 'bg-(--fd-ui-notice-success-bg) border-(--fd-ui-notice-success-border)', icon: 'check-circle', text: 'text-ui-success', plainIcon: 'check-circle', plainText: 'text-(--fd-ui-toast-success)' },
  error: { classes: 'bg-(--fd-ui-notice-error-bg) border-(--fd-ui-notice-error-border)', icon: 'x-circle', text: 'text-ui-danger', plainIcon: 'alert-circle', plainText: 'text-(--fd-ui-toast-error)' },
  info: { classes: 'bg-(--fd-ui-notice-info-bg) border-(--fd-ui-notice-info-border)', icon: 'info-circle', text: 'text-ui-info', plainIcon: 'info-circle', plainText: 'text-(--fd-ui-toast-info)' },
  warning: { classes: 'bg-(--fd-ui-notice-warning-bg) border-(--fd-ui-notice-warning-border)', icon: 'alert-triangle', text: 'text-ui-warning', plainIcon: 'alert-triangle', plainText: 'text-(--fd-ui-toast-warning)' },
};

const tone = computed(() => tones[props.tone]);
</script>

<template>
  <div
    :class="[
      'flex items-start gap-3 rounded-xl border p-4',
      plain ? 'border-(--fd-ui-card-border) bg-(--fd-ui-toast-bg) text-(--fd-ui-toast-text)' : ['border-l-4', tone.classes],
    ]"
    :role="props.tone === 'error' ? 'alert' : 'status'"
    data-fd-component="notice"
    :data-fd-variant="props.tone"
    :data-fd-plain="plain || undefined"
  >
    <Icon :icon="plain ? tone.plainIcon : tone.icon" :size="20" :class="plain ? ['shrink-0', tone.plainText] : ['mt-0.5', tone.text]" />
    <div :class="['min-w-0 flex-1 text-theme-sm', plain ? 'break-words' : 'text-ui-text']">
      <p v-if="title" :class="plain ? 'font-semibold' : 'font-medium'">{{ title }}</p>
      <div :class="title ? 'mt-1 text-ui-muted' : ''"><slot /></div>
    </div>
    <template v-if="dismissible">
      <!-- The icon alone, as on a toast. The `before` box makes it a 44px touch target. -->
      <button
        v-if="plain"
        type="button"
        class="relative flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-sm border-0 bg-transparent p-0 text-(--fd-ui-color-muted) before:absolute before:-inset-3 hover:text-(--fd-ui-toast-text) focus-visible:text-(--fd-ui-toast-text) focus-visible:outline-2 focus-visible:outline-current"
        :aria-label="__('Dismiss')"
        data-fd-action="notice-dismiss"
        @click="$emit('dismiss')"
      >
        <Icon icon="x" :size="20" />
      </button>
      <IconButton v-else icon="x" :label="__('Dismiss')" size="sm" class="-m-1" @click="$emit('dismiss')" />
    </template>
  </div>
</template>
