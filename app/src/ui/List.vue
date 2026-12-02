<script setup lang="ts">
import { RouterLink } from 'vue-router';
import Icon from '@/ui/icons/Icon.vue';
import type { IconRef } from '@/ui/icons/types';

export interface ListItem {
  id: string;
  title: string;
  description?: string;
  icon?: IconRef | string;
  /** Tints the icon box. */
  tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger';
  /** Text on the right (date, amount). */
  meta?: string;
  /** Link of the whole row or of its action. */
  action?: { label: string; to?: string; href?: string };
  /** Unread or new item (bold title, dot). */
  highlight?: boolean;
}

/**
 * Stacked rows with an icon, a title, a description, a meta text and an action (notifications, things
 * to do, activity). The `item` slot replaces the row content.
 */
withDefaults(defineProps<{ items: ListItem[]; divided?: boolean }>(), { divided: true });

const tones: Record<string, string> = {
  neutral: 'bg-ui-surface-muted text-ui-muted',
  info: 'bg-ui-info/10 text-ui-info',
  success: 'bg-ui-success/10 text-ui-success',
  warning: 'bg-ui-warning/10 text-ui-warning',
  danger: 'bg-ui-danger/10 text-ui-danger',
};
</script>

<template>
  <ul :class="['flex flex-col', divided ? 'divide-y divide-(--fd-ui-card-border)' : 'gap-2']" data-fd-component="list">
    <li v-for="item in items" :key="item.id" class="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <slot name="item" :item="item">
        <span v-if="item.icon" :class="['flex size-10 shrink-0 items-center justify-center rounded-lg', tones[item.tone ?? 'neutral']]">
          <Icon :icon="item.icon" :size="20" />
        </span>
        <div class="min-w-0 flex-1">
          <p :class="['flex items-center gap-2 text-theme-sm text-ui-text', item.highlight ? 'font-semibold' : 'font-medium']">
            <span v-if="item.highlight" class="size-2 shrink-0 rounded-full bg-ui-primary" aria-hidden="true" />
            <span class="min-w-0">{{ item.title }}</span>
          </p>
          <p v-if="item.description" class="mt-0.5 text-theme-sm text-ui-muted">{{ item.description }}</p>
        </div>
        <div class="flex shrink-0 flex-col items-end gap-1">
          <span v-if="item.meta" class="text-theme-xs text-ui-muted">{{ item.meta }}</span>
          <component
            :is="item.action.to ? RouterLink : 'a'"
            v-if="item.action"
            v-bind="item.action.to ? { to: item.action.to } : { href: item.action.href }"
            class="whitespace-nowrap text-theme-sm font-medium text-(--fd-ui-link-color) hover:text-(--fd-ui-link-hover-color)"
          >
            {{ item.action.label }}
          </component>
        </div>
      </slot>
    </li>
  </ul>
</template>
