<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, watch, watchEffect } from 'vue';
import Breadcrumb, { type BreadcrumbItem } from './Breadcrumb.vue';
import IconButton from './IconButton.vue';
import { breadcrumbKey } from './breadcrumb';
import { pageBarKey } from './pageBar';
import { __ } from '@/core/i18n';

const props = withDefaults(defineProps<{ title: string; description?: string; back?: boolean }>(), { description: '', back: false });

const emit = defineEmits<{ back: [] }>();

/** Breadcrumb from the shell (when it shows one), ending with this page. */
const trail = inject(breadcrumbKey, null);

/** Top bar of the phone app layout: it takes the title and "Back"; the breadcrumb is left out. */
const bar = inject(pageBarKey, null);
const inBar = computed(() => bar?.active.value ?? false);

const crumbs = computed<BreadcrumbItem[]>(() => {
  const items = trail?.value ?? [];

  if (items.length === 0 || inBar.value) {
    return [];
  }

  const last = items[items.length - 1];

  // The page is its navigation item: its title names the last step. Deeper pages add a step.
  return last.current ? [...items.slice(0, -1), { label: props.title }] : [...items, { label: props.title }];
});

const heading = ref<HTMLElement | null>(null);
const owner = Symbol('page-header');
let observer: IntersectionObserver | null = null;

if (bar) {
  watchEffect(() => {
    bar.state.owner = owner;
    bar.state.title = props.title;
    bar.state.back = props.back ? () => emit('back') : null;
  });

  // The title scrolled under the top bar (its height: 4rem at most, below the WordPress toolbar where it stays fixed).
  watch(
    [heading, inBar],
    ([element, active]) => {
      observer?.disconnect();
      observer = null;
      bar.state.scrolled = false;

      if (!element || !active || typeof IntersectionObserver === 'undefined') {
        return;
      }

      const toolbar = parseFloat(getComputedStyle(element).getPropertyValue('--fd-ui-toolbar-offset')) || 0;

      observer = new IntersectionObserver(
        ([entry]) => {
          if (bar.state.owner === owner) {
            bar.state.scrolled = !entry.isIntersecting && entry.boundingClientRect.top < (entry.rootBounds?.top ?? 0) + 1;
          }
        },
        { rootMargin: `-${Math.round(64 + toolbar)}px 0px 0px 0px` },
      );
      observer.observe(element);
    },
    { flush: 'post' },
  );

  onBeforeUnmount(() => {
    observer?.disconnect();

    if (bar.state.owner === owner) {
      Object.assign(bar.state, { title: '', back: null, scrolled: false, owner: null });
    }
  });
}
</script>

<template>
  <header class="flex flex-col gap-2" data-fd-component="page-header">
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div class="flex min-w-0 items-center gap-2">
        <IconButton v-if="back && !inBar" icon="chevron-left" :label="__('Back')" size="sm" @click="$emit('back')" />
        <div class="min-w-0">
          <h1 ref="heading" class="truncate text-theme-xl leading-tight text-(--fd-ui-heading-color) font-(--fd-ui-heading-weight) @2xl:text-title-xs">{{ title }}</h1>
          <p v-if="description" class="mt-1 text-theme-sm text-ui-muted">{{ description }}</p>
        </div>
      </div>
      <div v-if="$slots.actions" class="flex flex-wrap items-center gap-2"><slot name="actions" /></div>
      <Breadcrumb v-else-if="crumbs.length > 1" :items="crumbs" class="hidden @2xl:block" />
    </div>
    <Breadcrumb v-if="crumbs.length > 1" :items="crumbs" :class="$slots.actions ? '' : '@2xl:hidden'" />
  </header>
</template>
