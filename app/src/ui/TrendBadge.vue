<script setup lang="ts">
import { computed } from 'vue';
import Icon from '@/ui/icons/Icon.vue';
import { __, sprintf } from '@/core/i18n';

/**
 * Change in percent with an arrow: green when up, red when down (`inverse` swaps them, for values
 * where less is better). Null shows nothing.
 */
const props = withDefaults(defineProps<{ value: number | null; inverse?: boolean }>(), { inverse: false });

const up = computed(() => (props.value ?? 0) >= 0);
const good = computed(() => (props.inverse ? !up.value : up.value));
const text = computed(() => {
  const value = Math.abs(props.value ?? 0);

  return `${up.value ? '+' : '−'}${value.toLocaleString(document.documentElement.lang || undefined, { maximumFractionDigits: 1 })}%`;
});
</script>

<template>
  <span
    v-if="value !== null"
    :class="[
      'fd:inline-flex fd:w-fit fd:items-center fd:gap-0.5 fd:rounded-full fd:px-2 fd:py-0.5 fd:text-theme-xs fd:font-medium fd:tabular-nums',
      good ? 'fd:bg-(--fd-ui-trend-up-bg) fd:text-(--fd-ui-trend-up-text)' : 'fd:bg-(--fd-ui-trend-down-bg) fd:text-(--fd-ui-trend-down-text)',
    ]"
    data-fd-component="trend-badge"
  >
    <Icon :icon="up ? 'arrow-up' : 'arrow-down'" :size="14" />
    <!-- A plain span cannot carry aria-label: the words are in the text, for assistive technology only. -->
    <span aria-hidden="true">{{ text.slice(1) }}</span>
    <span class="fd:sr-only">{{ sprintf(up ? __('Up %s') : __('Down %s'), text.slice(1)) }}</span>
  </span>
</template>
