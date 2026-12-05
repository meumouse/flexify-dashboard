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
  <div class="fd:flex fd:flex-col fd:gap-4" data-fd-component="tabs">
    <div
      role="tablist"
      :aria-label="label"
      :class="[
        'fd:flex fd:max-w-full fd:gap-1 fd:relative fd:overflow-x-auto fd:[scrollbar-width:none] fd:overflow-y-hidden',
        variant === 'underline' ? 'fd:border-b fd:border-ui-border' : 'fd:rounded-lg fd:bg-ui-surface-muted fd:p-1',
        variant === 'pills' && !stretch ? 'fd:self-start' : '',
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
          'fd:inline-flex fd:items-center fd:gap-2 fd:whitespace-nowrap fd:py-2 fd:text-theme-sm fd:font-medium fd:transition-colors fd:duration-(--fd-ui-duration)',
          stretch ? 'fd:flex-1 fd:justify-center fd:px-1.5' : 'fd:px-3',
          'fd:focus-visible:outline-2 fd:focus-visible:outline-offset-[-2px] fd:focus-visible:outline-ui-primary',
          variant === 'underline'
            ? model === tab.value
              ? 'fd:-mb-px fd:border-b-2 fd:border-ui-primary fd:text-ui-primary'
              : 'fd:-mb-px fd:border-b-2 fd:border-transparent fd:text-ui-muted fd:hover:text-ui-text'
            : model === tab.value
              ? 'fd:rounded-lg fd:bg-ui-surface fd:text-ui-text fd:shadow-sm'
              : 'fd:rounded-lg fd:text-ui-muted fd:hover:text-ui-text',
        ]"
        @click="model = tab.value"
        @keydown="onKeydown($event, index)"
      >
        <Icon v-if="tab.icon" :icon="tab.icon" :size="18" />
        {{ tab.label }}
        <!-- The selected tab's primary colour is 4.4:1 on this grey, under the 4.5 text needs: its count is in the text colour. -->
        <span v-if="tab.badge !== undefined" :class="['fd:rounded-full fd:bg-ui-surface-muted fd:px-1.5 fd:text-theme-xs', model === tab.value ? 'fd:text-ui-text' : '']">{{ tab.badge }}</span>
      </button>
    </div>
    <div :id="`${id}-panel`" role="tabpanel" :aria-labelledby="`${id}-${model}`">
      <slot :active="model" />
    </div>
  </div>
</template>
