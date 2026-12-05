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
  <div role="radiogroup" :aria-label="label" class="fd:inline-flex fd:max-w-full fd:gap-0.5 fd:relative fd:overflow-x-auto fd:rounded-lg fd:bg-(--fd-ui-segmented-bg) fd:p-0.5" data-fd-component="segmented">
    <button
      v-for="(option, index) in options"
      :key="option.value"
      ref="buttons"
      type="button"
      role="radio"
      :aria-checked="model === option.value"
      :tabindex="model === option.value ? 0 : -1"
      :class="[
        'fd:shrink-0 fd:whitespace-nowrap fd:rounded-lg fd:font-medium fd:transition-colors fd:focus-visible:outline-2 fd:focus-visible:outline-ui-primary',
        size === 'sm' ? 'fd:px-3 fd:py-1.5 fd:text-theme-xs' : 'fd:px-4 fd:py-2 fd:text-theme-sm',
        model === option.value ? 'fd:bg-(--fd-ui-segmented-active-bg) fd:text-(--fd-ui-segmented-active-text) fd:shadow-sm' : 'fd:text-ui-muted fd:hover:text-ui-text',
      ]"
      @click="model = option.value"
      @keydown="onKeydown($event, index)"
    >
      {{ option.label }}
    </button>
  </div>
</template>
