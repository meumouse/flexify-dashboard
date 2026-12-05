<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import Icon from '@/ui/icons/Icon.vue';
import Tooltip from './Tooltip.vue';
import type { IconRef } from '@/ui/icons/types';

const props = withDefaults(
  defineProps<{
    label: string;
    /** Router path inside the panel. */
    to?: string;
    /** Full URL (external links, endpoints rendered by the server). */
    href?: string;
    newTab?: boolean;
    icon?: IconRef | string | null;
    active?: boolean;
    /** A child of this item is the current page (the item is styled as the active branch). */
    branchActive?: boolean;
    /** Short text next to the label ("New"). */
    badge?: string | number;
    /** Counter next to the label; hidden when zero or unknown. */
    count?: number | null;
    /** Accent style for an item the merchant wants to stand out. */
    highlight?: boolean;
    /**
     * "icons" shows only the icon (label stays for assistive technology and as a tooltip); "divided"
     * is a full-width row between dividers (the Classic panel card).
     */
    variant?: 'list' | 'pills' | 'icons' | 'divided';
    /** 1 for the items of a submenu. */
    level?: number;
    cssClass?: string;
  }>(),
  {
    to: undefined,
    href: undefined,
    newTab: false,
    icon: null,
    active: false,
    branchActive: false,
    badge: undefined,
    count: null,
    highlight: false,
    variant: 'list',
    level: 0,
    cssClass: '',
  },
);

const tag = computed(() => (props.to ? RouterLink : 'a'));
const attrs = computed(() =>
  props.to ? { to: props.to } : { href: props.href, target: props.newTab ? '_blank' : undefined, rel: props.newTab ? 'noopener' : undefined },
);
const showCount = computed(() => typeof props.count === 'number' && props.count > 0);
const compact = computed(() => props.variant === 'icons');
</script>

<template>
  <!-- Icons only: the label shows in a tooltip beside the rail (it repeats the hidden label). -->
  <Tooltip :text="label" placement="right" :disabled="!compact" :describe="false">
    <component
      :is="tag"
      v-bind="attrs"
      :aria-current="active ? 'page' : undefined"
      :class="[
        'fd:group fd:relative fd:flex fd:items-center fd:gap-3 fd:whitespace-nowrap fd:transition-colors fd:duration-(--fd-ui-duration)',
        variant === 'divided' ? '' : 'fd:font-medium',
        'fd:focus-visible:outline-2 fd:focus-visible:outline-offset-[-2px] fd:focus-visible:outline-ui-primary',
        variant === 'divided' ? '' : 'fd:rounded-lg',
        compact
          ? 'fd:justify-center fd:size-11'
          : variant === 'divided'
            ? level > 0
              ? 'fd:min-h-11 fd:py-2.5 fd:pl-14 fd:pr-5 fd:text-theme-xs'
              : 'fd:min-h-12 fd:px-5 fd:py-3 fd:text-theme-sm'
            : level > 0
              ? 'fd:min-h-10 fd:py-2 fd:pl-11 fd:pr-3 fd:text-theme-xs'
              : 'fd:min-h-11 fd:px-3 fd:py-2.5 fd:text-theme-sm',
        variant === 'pills' && active ? 'fd:bg-ui-primary fd:text-ui-primary-contrast fd:font-medium' : '',
        variant !== 'pills' && active ? 'fd:bg-(--fd-ui-nav-item-active-bg) fd:text-(--fd-ui-nav-item-active-text) fd:font-medium' : '',
        !active && branchActive ? 'fd:text-(--fd-ui-nav-item-active-text) fd:font-medium fd:hover:bg-(--fd-ui-nav-item-hover-bg)' : '',
        !active && !branchActive && highlight ? 'fd:text-ui-primary fd:font-medium fd:hover:bg-(--fd-ui-nav-item-hover-bg)' : '',
        !active && !branchActive && !highlight ? 'fd:text-(--fd-ui-nav-item-text) fd:hover:bg-(--fd-ui-nav-item-hover-bg) fd:hover:text-(--fd-ui-nav-item-hover-text)' : '',
        cssClass,
      ]"
      data-fd-component="nav-item"
    >
      <Icon
        v-if="icon && level === 0"
        :icon="icon"
        :size="22"
        :class="['fd:shrink-0', active || branchActive || highlight ? '' : 'fd:text-(--fd-ui-nav-item-icon) fd:transition-colors fd:group-hover:text-current']"
      />
      <span :class="compact ? 'fd:sr-only' : 'fd:min-w-0 fd:flex-1 fd:truncate'">{{ label }}</span>
      <template v-if="!compact">
        <span v-if="badge !== undefined && badge !== ''" class="fd:rounded-full fd:bg-(--fd-ui-nav-badge-bg) fd:px-2 fd:py-0.5 fd:text-theme-2xs fd:font-semibold fd:uppercase fd:tracking-wide fd:text-(--fd-ui-nav-badge-text)">{{ badge }}</span>
        <span
          v-if="showCount"
          :class="[
            'fd:min-w-6 fd:rounded-full fd:px-1.5 fd:py-0.5 fd:text-center fd:text-theme-xs fd:tabular-nums',
            active && variant === 'pills' ? 'fd:bg-ui-primary-contrast/20 fd:text-ui-primary-contrast' : 'fd:bg-(--fd-ui-nav-count-bg) fd:text-(--fd-ui-nav-count-text)',
          ]"
        >
          {{ count }}
        </span>
        <slot name="end" />
      </template>
      <!-- Icons only: a dot tells there is something to see. -->
      <span v-else-if="showCount" aria-hidden="true" class="fd:absolute fd:right-2 fd:top-2 fd:size-2 fd:rounded-full fd:bg-ui-primary" />
    </component>
  </Tooltip>
</template>
