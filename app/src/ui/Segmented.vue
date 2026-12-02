<script setup lang="ts">
import { ref } from 'vue';

export interface SegmentedOption {
  value: string;
  label: string;
}

/**
 * Segmented control: a few mutually exclusive choices side by side (chart period, list layout). A
 * radio group: arrow keys move the choice, only the chosen segment is in the tab order.
 */
const model = defineModel<string>({ required: true });

const props = withDefaults(defineProps<{ options: SegmentedOption[]; label: string; size?: 'sm' | 'md' }>(), { size: 'sm' });

const buttons = ref<HTMLElement[]>([]);

function onKeydown(event: KeyboardEvent, index: number): void {
  const moves: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

  if (!(event.key in moves)) {
    return;
  }

  event.preventDefault();

  const next = (index + moves[event.key] + props.options.length) % props.options.length;

  model.value = props.options[next].value;
  buttons.value[next]?.focus();
}
</script>

<template>
  <div role="radiogroup" :aria-label="label" class="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-lg bg-(--fd-ui-segmented-bg) p-0.5" data-fd-component="segmented">
    <button
      v-for="(option, index) in options"
      :key="option.value"
      ref="buttons"
      type="button"
      role="radio"
      :aria-checked="model === option.value"
      :tabindex="model === option.value ? 0 : -1"
      :class="[
        'shrink-0 whitespace-nowrap rounded-lg font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ui-primary',
        size === 'sm' ? 'px-3 py-1.5 text-theme-xs' : 'px-4 py-2 text-theme-sm',
        model === option.value ? 'bg-(--fd-ui-segmented-active-bg) text-(--fd-ui-segmented-active-text) shadow-sm' : 'text-ui-muted hover:text-ui-text',
      ]"
      @click="model = option.value"
      @keydown="onKeydown($event, index)"
    >
      {{ option.label }}
    </button>
  </div>
</template>
