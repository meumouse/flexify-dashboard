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
        'group relative flex items-center gap-3 whitespace-nowrap transition-colors duration-(--fd-ui-duration)',
        variant === 'divided' ? '' : 'font-medium',
        'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ui-primary',
        variant === 'divided' ? '' : 'rounded-lg',
        compact
          ? 'justify-center size-11'
          : variant === 'divided'
            ? level > 0
              ? 'min-h-11 py-2.5 pl-14 pr-5 text-theme-xs'
              : 'min-h-12 px-5 py-3 text-theme-sm'
            : level > 0
              ? 'min-h-10 py-2 pl-11 pr-3 text-theme-xs'
              : 'min-h-11 px-3 py-2.5 text-theme-sm',
        variant === 'pills' && active ? 'bg-ui-primary text-ui-primary-contrast font-medium' : '',
        variant !== 'pills' && active ? 'bg-(--fd-ui-nav-item-active-bg) text-(--fd-ui-nav-item-active-text) font-medium' : '',
        !active && branchActive ? 'text-(--fd-ui-nav-item-active-text) font-medium hover:bg-(--fd-ui-nav-item-hover-bg)' : '',
        !active && !branchActive && highlight ? 'text-ui-primary font-medium hover:bg-(--fd-ui-nav-item-hover-bg)' : '',
        !active && !branchActive && !highlight ? 'text-(--fd-ui-nav-item-text) hover:bg-(--fd-ui-nav-item-hover-bg) hover:text-(--fd-ui-nav-item-hover-text)' : '',
        cssClass,
      ]"
      data-fd-component="nav-item"
    >
      <Icon
        v-if="icon && level === 0"
        :icon="icon"
        :size="22"
        :class="['shrink-0', active || branchActive || highlight ? '' : 'text-(--fd-ui-nav-item-icon) transition-colors group-hover:text-current']"
      />
      <span :class="compact ? 'sr-only' : 'min-w-0 flex-1 truncate'">{{ label }}</span>
      <template v-if="!compact">
        <span v-if="badge !== undefined && badge !== ''" class="rounded-full bg-(--fd-ui-nav-badge-bg) px-2 py-0.5 text-theme-2xs font-semibold uppercase tracking-wide text-(--fd-ui-nav-badge-text)">{{ badge }}</span>
        <span
          v-if="showCount"
          :class="[
            'min-w-6 rounded-full px-1.5 py-0.5 text-center text-theme-xs tabular-nums',
            active && variant === 'pills' ? 'bg-ui-primary-contrast/20 text-ui-primary-contrast' : 'bg-(--fd-ui-nav-count-bg) text-(--fd-ui-nav-count-text)',
          ]"
        >
          {{ count }}
        </span>
        <slot name="end" />
      </template>
      <!-- Icons only: a dot tells there is something to see. -->
      <span v-else-if="showCount" aria-hidden="true" class="absolute right-2 top-2 size-2 rounded-full bg-ui-primary" />
    </component>
  </Tooltip>
</template>
