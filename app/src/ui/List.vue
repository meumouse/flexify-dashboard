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
  neutral: 'fd:bg-ui-surface-muted fd:text-ui-muted',
  info: 'fd:bg-ui-info/10 fd:text-ui-info',
  success: 'fd:bg-ui-success/10 fd:text-ui-success',
  warning: 'fd:bg-ui-warning/10 fd:text-ui-warning',
  danger: 'fd:bg-ui-danger/10 fd:text-ui-danger',
};
</script>

<template>
  <ul :class="['fd:flex fd:flex-col', divided ? 'fd:divide-y fd:divide-(--fd-ui-card-border)' : 'fd:gap-2']" data-fd-component="list">
    <li v-for="item in items" :key="item.id" class="fd:flex fd:items-start fd:gap-3 fd:py-3 fd:first:pt-0 fd:last:pb-0">
      <slot name="item" :item="item">
        <span v-if="item.icon" :class="['fd:flex fd:size-10 fd:shrink-0 fd:items-center fd:justify-center fd:rounded-lg', tones[item.tone ?? 'neutral']]">
          <Icon :icon="item.icon" :size="20" />
        </span>
        <div class="fd:min-w-0 fd:flex-1">
          <p :class="['fd:flex fd:items-center fd:gap-2 fd:text-theme-sm fd:text-ui-text', item.highlight ? 'fd:font-semibold' : 'fd:font-medium']">
            <span v-if="item.highlight" class="fd:size-2 fd:shrink-0 fd:rounded-full fd:bg-ui-primary" aria-hidden="true" />
            <span class="fd:min-w-0">{{ item.title }}</span>
          </p>
          <p v-if="item.description" class="fd:mt-0.5 fd:text-theme-sm fd:text-ui-muted">{{ item.description }}</p>
        </div>
        <div class="fd:flex fd:shrink-0 fd:flex-col fd:items-end fd:gap-1">
          <span v-if="item.meta" class="fd:text-theme-xs fd:text-ui-muted">{{ item.meta }}</span>
          <component
            :is="item.action.to ? RouterLink : 'a'"
            v-if="item.action"
            v-bind="item.action.to ? { to: item.action.to } : { href: item.action.href }"
            class="fd:whitespace-nowrap fd:text-theme-sm fd:font-medium fd:text-(--fd-ui-link-color) fd:hover:text-(--fd-ui-link-hover-color)"
          >
            {{ item.action.label }}
          </component>
        </div>
      </slot>
    </li>
  </ul>
</template>
