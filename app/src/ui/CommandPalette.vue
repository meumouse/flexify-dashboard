<script setup lang="ts">
import { computed, inject, nextTick, ref, useId, watch } from 'vue';
import { routerKey } from 'vue-router';
import Icon from '@/ui/icons/Icon.vue';
import Spinner from './Spinner.vue';
import { useModalDialog } from '@/composables/useModalDialog';
import { isCommitEnter } from './form';
import type { IconRef } from '@/ui/icons/types';
import { __ } from '@/core/i18n';

export interface CommandItem {
  id: string;
  label: string;
  description?: string;
  icon?: IconRef | string | null;
  /** Router path inside the panel. */
  to?: string;
  /** Full URL. */
  href?: string;
  /** Run instead of navigating (a quick action such as switching the colour scheme). */
  action?: () => void;
}

export interface CommandGroup {
  label: string;
  items: CommandItem[];
}

/**
 * Search dialog (Ctrl K / ⌘K): a text field over grouped results. Arrow keys move through the results,
 * Enter opens the active one, Escape closes. The parent filters the results from `query`.
 */
const open = defineModel<boolean>('open', { default: false });
const query = defineModel<string>('query', { default: '' });

const props = withDefaults(
  defineProps<{
    groups: CommandGroup[];
    loading?: boolean;
    placeholder?: string;
    /** How to go to an item's `href`. The default loads the page; a host that can show it in place passes its own. */
    go?: (href: string) => void;
  }>(),
  { loading: false, placeholder: '', go: (href: string) => window.location.assign(href) },
);

const id = `fd-command-${useId()}`;
// Optional: the admin shell has no router, and its items are full-page links or actions.
const router = inject(routerKey, null);
const panel = ref<HTMLDialogElement | null>(null);
const input = ref<HTMLInputElement | null>(null);
const active = ref(0);

const flat = computed(() => props.groups.flatMap((group) => group.items));

const { handlers } = useModalDialog(panel, open);

watch(query, () => (active.value = 0));
watch(open, async (value) => {
  if (value) {
    active.value = 0;
    await nextTick();
    input.value?.focus();
  }
});

function choose(item: CommandItem | undefined): void {
  if (!item) {
    return;
  }

  open.value = false;

  if (item.action) {
    item.action();
  } else if (item.to && router) {
    void router.push(item.to);
  } else if (item.href) {
    props.go(item.href);
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();

    const count = flat.value.length;

    if (count) {
      active.value = (active.value + (event.key === 'ArrowDown' ? 1 : -1) + count) % count;
      document.getElementById(`${id}-option-${active.value}`)?.scrollIntoView({ block: 'nearest' });
    }

    return;
  }

  if (event.key === 'Enter') {
    event.preventDefault();

    // An Enter that confirms an IME composition only finishes the text being typed.
    if (isCommitEnter(event)) {
      choose(flat.value[active.value]);
    }

    return;
  }
}

/** Index of an item in the flat list (for ids and the active state). */
const indexOf = (item: CommandItem) => flat.value.indexOf(item);
</script>

<template>
  <dialog
    ref="panel"
    closedby="any"
    :aria-label="__('Search')"
    class="fd-dialog m-0 mx-auto mt-[10vh] max-h-[75dvh] w-[calc(100%-1.5rem)] max-w-xl flex-col overflow-hidden rounded-2xl border-0 bg-(--fd-ui-modal-bg) p-0 shadow-xl open:flex open:animate-fd-slide-up backdrop:bg-(--fd-ui-modal-overlay) sm:mt-[12vh]"
    data-fd-component="command-palette"
    v-on="handlers"
    @keydown="onKeydown"
  >
    <template v-if="open">
      <div class="flex items-center gap-3 border-b border-ui-border px-4">
        <Icon icon="search" :size="20" class="shrink-0 text-ui-muted" />
        <input
          ref="input"
          v-model="query"
          type="text"
          role="combobox"
          aria-autocomplete="list"
          :aria-expanded="flat.length > 0"
          :aria-controls="`${id}-list`"
          :aria-activedescendant="flat.length ? `${id}-option-${active}` : undefined"
          :aria-label="__('Search')"
          enterkeyhint="search"
          :placeholder="placeholder || __('Search pages, orders and downloads…')"
          class="h-14 min-w-0 flex-1 bg-transparent text-theme-md text-ui-text outline-none shadow-none! placeholder:text-ui-muted"
        />
        <Spinner v-if="loading" :size="18" />
        <kbd class="hidden rounded-sm border border-ui-border px-1.5 py-0.5 text-theme-2xs text-ui-muted sm:block">Esc</kbd>
      </div>
      <div :id="`${id}-list`" role="listbox" class="min-h-0 flex-1 overflow-y-auto p-2">
        <template v-for="group in groups" :key="group.label">
          <p v-if="group.items.length" class="px-3 pb-1 pt-3 text-theme-xs font-semibold uppercase tracking-wider text-ui-muted" role="presentation">{{ group.label }}</p>
          <div
            v-for="item in group.items"
            :id="`${id}-option-${indexOf(item)}`"
            :key="item.id"
            role="option"
            :aria-selected="indexOf(item) === active"
            :class="['flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5', indexOf(item) === active ? 'bg-(--fd-ui-dropdown-item-hover-bg)' : '']"
            @mousemove="active = indexOf(item)"
            @click="choose(item)"
          >
            <Icon :icon="item.icon ?? 'arrow-right'" :size="18" class="shrink-0 text-ui-muted" />
            <span class="min-w-0 flex-1">
              <span class="block truncate text-theme-sm text-ui-text">{{ item.label }}</span>
              <span v-if="item.description" class="block truncate text-theme-xs text-ui-muted">{{ item.description }}</span>
            </span>
            <Icon v-if="indexOf(item) === active" icon="chevron-right" :size="16" class="text-ui-muted" />
          </div>
        </template>
        <p v-if="!flat.length && !loading" class="px-3 py-8 text-center text-theme-sm text-ui-muted">
          {{ query.trim().length ? __('Nothing found.') : __('Type to search.') }}
        </p>
      </div>
    </template>
  </dialog>
</template>
