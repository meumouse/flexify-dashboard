<script setup lang="ts">
import { RouterLink } from 'vue-router';
import Icon from '@/ui/icons/Icon.vue';
import { __ } from '@/core/i18n';

export interface BreadcrumbItem {
  label: string;
  /** Router path inside the panel. */
  to?: string;
  /** Full URL. */
  href?: string;
  /** The page itself (its own navigation item): a page header shows its title in this step. */
  current?: boolean;
}

/** Trail of the current page: every item links back except the last one (the current page). */
defineProps<{ items: BreadcrumbItem[] }>();
</script>

<template>
  <nav v-if="items.length > 1" :aria-label="__('Breadcrumb')" data-fd-component="breadcrumb">
    <ol class="fd:flex fd:flex-wrap fd:items-center fd:gap-1.5 fd:text-theme-sm">
      <li v-for="(item, index) in items" :key="index" class="fd:flex fd:min-w-0 fd:items-center fd:gap-1.5">
        <Icon v-if="index > 0" icon="chevron-right" :size="16" class="fd:shrink-0 fd:text-(--fd-ui-breadcrumb-separator)" />
        <!-- The current page is never truncated: the ancestors give way first. -->
        <span v-if="index === items.length - 1" aria-current="page" class="fd:min-w-0 fd:break-words fd:text-(--fd-ui-breadcrumb-current)">{{ item.label }}</span>
        <component
          :is="item.to ? RouterLink : 'a'"
          v-else
          v-bind="item.to ? { to: item.to } : { href: item.href }"
          class="fd:truncate fd:text-(--fd-ui-breadcrumb-link) fd:underline-offset-2 fd:transition-colors fd:hover:text-(--fd-ui-breadcrumb-link-hover) fd:hover:underline fd:focus-visible:underline"
        >
          {{ item.label }}
        </component>
      </li>
    </ol>
  </nav>
</template>
