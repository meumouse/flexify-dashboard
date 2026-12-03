<script setup lang="ts">
import { useId } from 'vue';
import Icon from '@/ui/icons/Icon.vue';
import type { IconRef } from '@/ui/icons/types';

export interface TabItem {
  value: string;
  label: string;
  icon?: IconRef | string;
  badge?: string | number;
}

const model = defineModel<string>({ required: true });

const props = withDefaults(
  defineProps<{
    tabs: TabItem[];
    variant?: 'underline' | 'pills';
    /** Tabs share the whole width (narrow sidebars). */
    stretch?: boolean;
    /** Accessible name of the tab list ("Order status"). */
    label?: string;
  }>(),
  { variant: 'underline', stretch: false, label: undefined },
);

const id = `fd-tabs-${useId()}`;

function onKeydown(event: KeyboardEvent, index: number): void {
  const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;

  if (!step) {
    return;
  }

  event.preventDefault();

  const next = props.tabs[(index + step + props.tabs.length) % props.tabs.length];

  model.value = next.value;
  document.getElementById(`${id}-${next.value}`)?.focus();
}
</script>

<template>
  <div class="flex flex-col gap-4" data-fd-component="tabs">
    <div
      role="tablist"
      :aria-label="label"
      :class="[
        'flex max-w-full gap-1 overflow-x-auto [scrollbar-width:none] overflow-y-hidden',
        variant === 'underline' ? 'border-b border-ui-border' : 'rounded-lg bg-ui-surface-muted p-1',
        variant === 'pills' && !stretch ? 'self-start' : '',
      ]"
    >
      <button
        v-for="(tab, index) in tabs"
        :id="`${id}-${tab.value}`"
        :key="tab.value"
        type="button"
        role="tab"
        :aria-selected="model === tab.value"
        :tabindex="model === tab.value ? 0 : -1"
        :class="[
          'inline-flex items-center gap-2 whitespace-nowrap py-2 text-theme-sm font-medium transition-colors duration-(--fd-ui-duration)',
          stretch ? 'flex-1 justify-center px-1.5' : 'px-3',
          'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ui-primary',
          variant === 'underline'
            ? model === tab.value
              ? '-mb-px border-b-2 border-ui-primary text-ui-primary'
              : '-mb-px border-b-2 border-transparent text-ui-muted hover:text-ui-text'
            : model === tab.value
              ? 'rounded-lg bg-ui-surface text-ui-text shadow-sm'
              : 'rounded-lg text-ui-muted hover:text-ui-text',
        ]"
        @click="model = tab.value"
        @keydown="onKeydown($event, index)"
      >
        <Icon v-if="tab.icon" :icon="tab.icon" :size="18" />
        {{ tab.label }}
        <!-- The selected tab's primary colour is 4.4:1 on this grey, under the 4.5 text needs: its count is in the text colour. -->
        <span v-if="tab.badge !== undefined" :class="['rounded-full bg-ui-surface-muted px-1.5 text-theme-xs', model === tab.value ? 'text-ui-text' : '']">{{ tab.badge }}</span>
      </button>
    </div>
    <div :id="`${id}-panel`" role="tabpanel" :aria-labelledby="`${id}-${model}`">
      <slot :active="model" />
    </div>
  </div>
</template>
