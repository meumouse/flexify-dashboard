<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { RouterLink } from 'vue-router';
import Icon from '@/ui/icons/Icon.vue';
import IconButton from './IconButton.vue';
import Popover from './Popover.vue';
import type { BadgeTone } from './Badge.vue';
import type { IconRef } from '@/ui/icons/types';

export interface DropdownItem {
  id: string;
  label: string;
  icon?: IconRef | string;
  /** Colored dot before the label, for an item that stands for a status (same tones as `Badge`). */
  tone?: BadgeTone;
  danger?: boolean;
  disabled?: boolean;
  /** Router path: the item navigates inside the panel. */
  to?: string;
  /** URL: the item is a link. */
  href?: string;
  /** Open the link in a new tab. */
  newTab?: boolean;
  /** Counter at the end of the item (hidden when zero or missing). */
  count?: number | null;
  /**
   * An on/off item (`menuitemcheckbox`), for a menu that toggles things such as visible columns or
   * cards: `aria-checked` says the state the icon only shows. Left out, the item is a plain action.
   */
  checked?: boolean;
  /** A divider line instead of an item (label unused). */
  separator?: boolean;
}

withDefaults(
  defineProps<{
    items: DropdownItem[];
    label: string;
    icon?: IconRef | string;
    align?: 'left' | 'right';
    width?: string;
    /** On phones, open as a bottom sheet (Popover `sheet`). */
    sheet?: boolean;
  }>(),
  { icon: 'dots-vertical', align: 'right', width: undefined, sheet: false },
);

const emit = defineEmits<{ select: [id: string] }>();

const open = ref(false);
const list = ref<HTMLElement | null>(null);

function menuItems(): HTMLElement[] {
  return [...(list.value?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([aria-disabled="true"])') ?? [])];
}

/** Arrow keys, Home and End move between the items (WAI-ARIA menu pattern). */
function onKeydown(event: KeyboardEvent): void {
  const items = menuItems();
  const index = items.indexOf(document.activeElement as HTMLElement);
  const moves: Record<string, number> = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 };

  if (event.key in moves && items.length) {
    event.preventDefault();
    items[(moves[event.key] + items.length) % items.length]?.focus();
  }
}

async function onOpen(toggle: () => void): Promise<void> {
  toggle();
  await nextTick();
  menuItems()[0]?.focus();
}

function choose(item: DropdownItem, close: () => void): void {
  if (item.disabled) {
    return;
  }

  close();
  emit('select', item.id);
}

const countClass = 'fd:ml-auto fd:min-w-6 fd:rounded-full fd:bg-(--fd-ui-nav-count-bg) fd:px-1.5 fd:py-0.5 fd:text-center fd:text-theme-xs fd:tabular-nums fd:text-(--fd-ui-nav-count-text)';

const dotClass: Record<BadgeTone, string> = {
  neutral: 'fd:bg-ui-muted',
  success: 'fd:bg-ui-success',
  info: 'fd:bg-ui-info',
  warning: 'fd:bg-ui-warning',
  danger: 'fd:bg-ui-danger',
};

const itemClass = (item: DropdownItem) => [
  'fd:flex fd:w-full fd:items-center fd:gap-2 fd:rounded-lg fd:px-3 fd:py-2 fd:text-left fd:text-theme-sm fd:max-sm:min-h-11 fd:transition-colors fd:focus-visible:outline-none',
  item.disabled ? 'fd:cursor-not-allowed fd:opacity-50' : '',
  item.danger ? 'fd:text-ui-danger fd:hover:bg-ui-danger/10 fd:focus-visible:bg-ui-danger/10' : 'fd:text-(--fd-ui-dropdown-item-text) fd:hover:bg-(--fd-ui-dropdown-item-hover-bg) fd:focus-visible:bg-(--fd-ui-dropdown-item-hover-bg)',
];
</script>

<template>
  <Popover v-model:open="open" :sheet="sheet" role="menu" :align="align === 'right' ? 'end' : 'start'" :width="width" data-fd-component="dropdown">
    <template #trigger="{ toggle, attrs }">
      <slot name="trigger" :open="open" :toggle="() => onOpen(toggle)" :attrs="attrs">
        <IconButton :icon="icon" :label="label" size="sm" v-bind="attrs" @click="onOpen(toggle)" />
      </slot>
    </template>
    <template #default="{ close }">
      <slot name="header" :close="close" />
      <ul ref="list" role="menu" :aria-label="label" class="fd:min-w-44 fd:p-1" @keydown="onKeydown">
        <template v-for="item in items" :key="item.id">
          <li v-if="item.separator" role="separator" class="fd:my-1 fd:h-px fd:bg-(--fd-ui-dropdown-border)" />
          <li v-else role="none">
            <RouterLink v-if="item.to" :to="item.to" role="menuitem" :class="itemClass(item)" @click="choose(item, close)">
              <Icon v-if="item.icon" :icon="item.icon" :size="18" />
              <span v-else-if="item.tone" class="fd:flex fd:w-4.5 fd:shrink-0 fd:justify-center" aria-hidden="true" data-fd-part="dot"><span :class="['fd:size-2 fd:rounded-full', dotClass[item.tone]]" /></span>
              {{ item.label }}
              <span v-if="item.count" :class="countClass">{{ item.count }}</span>
            </RouterLink>
            <a v-else-if="item.href" :href="item.href" role="menuitem" :target="item.newTab ? '_blank' : undefined" :rel="item.newTab ? 'noopener' : undefined" :class="itemClass(item)" @click="choose(item, close)">
              <Icon v-if="item.icon" :icon="item.icon" :size="18" />
              <span v-else-if="item.tone" class="fd:flex fd:w-4.5 fd:shrink-0 fd:justify-center" aria-hidden="true" data-fd-part="dot"><span :class="['fd:size-2 fd:rounded-full', dotClass[item.tone]]" /></span>
              {{ item.label }}
              <span v-if="item.count" :class="countClass">{{ item.count }}</span>
            </a>
            <button
              v-else
              type="button"
              :role="item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'"
              :aria-checked="item.checked"
              :aria-disabled="item.disabled ? 'true' : undefined"
              :class="itemClass(item)"
              @click="choose(item, close)"
            >
              <Icon v-if="item.icon" :icon="item.icon" :size="18" />
              <span v-else-if="item.tone" class="fd:flex fd:w-4.5 fd:shrink-0 fd:justify-center" aria-hidden="true" data-fd-part="dot"><span :class="['fd:size-2 fd:rounded-full', dotClass[item.tone]]" /></span>
              {{ item.label }}
            </button>
          </li>
        </template>
      </ul>
      <slot name="footer" :close="close" />
    </template>
  </Popover>
</template>
