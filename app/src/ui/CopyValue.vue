<script setup lang="ts">
import { computed, ref } from 'vue';
import IconButton from './IconButton.vue';
import { __, sprintf } from '@/core/i18n';

/**
 * A value to copy (tracking number, license key, coupon): monospaced text and a copy button that
 * confirms for two seconds. Falls back to selecting the text when the clipboard is not available.
 */
const props = withDefaults(defineProps<{ value: string; label?: string }>(), { label: '' });

const copied = ref(false);
/** The clipboard refused (permission, insecure page): said on screen too, not only announced. */
const failed = ref(false);
const text = ref<HTMLElement | null>(null);
let timer = 0;

/** "Copy Tracking number": several bare "Copy" buttons on one page sound alike to screen readers. */
const copyLabel = computed(() =>
  props.label
    ? /* translators: %s: name of the value to copy (tracking number, license key) */
      sprintf(__('Copy %s'), props.label)
    : __('Copy'),
);

async function copy(): Promise<void> {
  failed.value = false;

  try {
    await navigator.clipboard.writeText(props.value);
    copied.value = true;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => (copied.value = false), 2000);
  } catch {
    failed.value = true;

    const selection = window.getSelection();
    const range = document.createRange();

    if (text.value && selection) {
      range.selectNodeContents(text.value);
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }
}
</script>

<template>
  <div class="fd:flex fd:min-w-0 fd:flex-col fd:gap-1" data-fd-component="copy-field">
    <div class="fd:flex fd:min-w-0 fd:items-center fd:gap-1 fd:rounded-lg fd:border fd:border-(--fd-ui-input-border) fd:bg-ui-surface-muted fd:py-1 fd:pl-3 fd:pr-1">
      <span v-if="label" class="fd:shrink-0 fd:text-theme-xs fd:text-ui-muted">{{ label }}</span>
      <span ref="text" class="fd:min-w-0 fd:flex-1 fd:truncate fd:font-mono fd:text-theme-sm fd:text-ui-text">{{ value }}</span>
      <IconButton :icon="copied ? 'check' : 'copy'" size="sm" :label="copied ? __('Copied') : copyLabel" @click="copy" />
    </div>
    <!-- Outside the button, so its changing name isn't the only announcement. -->
    <p :class="failed ? 'fd:text-theme-xs fd:text-ui-danger' : 'fd:sr-only'" aria-live="polite">
      {{ failed ? __('Could not copy. The text is selected: copy it with your keyboard.') : copied ? __('Copied') : '' }}
    </p>
  </div>
</template>
