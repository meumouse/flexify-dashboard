<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue';
import Icon from '@/ui/icons/Icon.vue';
import { __ } from '@/core/i18n';
import { showInTopLayer } from '@/composables/topLayer';
import { controlBase, controlSizes, isCommitEnter, useFieldContext, type ControlSize } from './form';

export interface SelectOption {
  value: string;
  label: string;
  /** Secondary line under the label. */
  meta?: string;
  disabled?: boolean;
}

const model = defineModel<string>({ default: '' });

const props = withDefaults(
  defineProps<{
    options: SelectOption[];
    placeholder?: string;
    size?: ControlSize;
    disabled?: boolean;
    id?: string;
    /** Show a search box; on by default for lists longer than 8 options. */
    searchable?: boolean;
    /** Accessible name when there is no visible label (FormField). */
    ariaLabel?: string;
  }>(),
  { placeholder: undefined, size: 'md', disabled: false, id: undefined, searchable: undefined, ariaLabel: undefined },
);

const emit = defineEmits<{ change: [value: string] }>();

const field = useFieldContext();
const uid = `fd-select-${useId()}`;
const triggerId = computed(() => props.id ?? field?.id ?? `${uid}-trigger`);
const listId = `${uid}-list`;

const root = ref<HTMLElement | null>(null);
const trigger = ref<HTMLButtonElement | null>(null);
const menu = ref<HTMLElement | null>(null);
const search = ref<HTMLInputElement | null>(null);
const open = ref(false);
const query = ref('');
const active = ref(-1);
const menuStyle = ref<Record<string, string>>({});

const selected = computed(() => props.options.find((option) => option.value === model.value) ?? null);
const showSearch = computed(() => props.searchable ?? props.options.length > 8);

const filtered = computed(() => {
  const needle = query.value.trim().toLowerCase();

  if (needle === '') {
    return props.options;
  }

  return props.options.filter((option) => `${option.label} ${option.meta ?? ''}`.toLowerCase().includes(needle));
});

function optionId(index: number): string {
  return `${uid}-option-${index}`;
}

/** Next enabled option from `from` in `step` direction, or -1. */
function enabledFrom(from: number, step: 1 | -1): number {
  for (let index = from; index >= 0 && index < filtered.value.length; index += step) {
    if (!filtered.value[index].disabled) {
      return index;
    }
  }

  return -1;
}

function show(): void {
  if (!props.disabled && !open.value) {
    open.value = true;
  }
}

function close(refocus = true): void {
  if (open.value) {
    open.value = false;

    if (refocus) {
      trigger.value?.focus();
    }
  }
}

function toggle(): void {
  if (open.value) {
    close();
  } else {
    show();
  }
}

function choose(option: SelectOption): void {
  if (option.disabled) {
    return;
  }

  if (option.value !== model.value) {
    model.value = option.value;
    emit('change', option.value);
  }

  close();
}

function move(step: 1 | -1): void {
  const next = enabledFrom(active.value + step, step);

  if (next !== -1) {
    active.value = next;
  }
}

let typed = '';
let typedTimer: ReturnType<typeof setTimeout> | undefined;

/** Without a search box, typing jumps to the first option starting with the typed letters. */
function typeahead(key: string): void {
  clearTimeout(typedTimer);
  typed += key.toLowerCase();
  typedTimer = setTimeout(() => (typed = ''), 600);

  const index = filtered.value.findIndex((option) => !option.disabled && option.label.toLowerCase().startsWith(typed));

  if (index !== -1) {
    active.value = index;

    if (!open.value) {
      choose(filtered.value[index]);
    }
  }
}

function onKeydown(event: KeyboardEvent): void {
  switch (event.key) {
    case 'ArrowDown':
    case 'ArrowUp':
      event.preventDefault();

      if (open.value) {
        move(event.key === 'ArrowDown' ? 1 : -1);
      } else {
        show();
      }

      break;
    case 'Home':
    case 'End':
      if (open.value) {
        event.preventDefault();
        active.value = event.key === 'Home' ? enabledFrom(0, 1) : enabledFrom(filtered.value.length - 1, -1);
      }

      break;
    case 'Enter':
      event.preventDefault();

      // In the search box, an Enter that confirms an IME composition only finishes the query.
      if (!isCommitEnter(event)) {
        break;
      }

      if (open.value && filtered.value[active.value]) {
        choose(filtered.value[active.value]);
      } else {
        toggle();
      }

      break;
    case ' ':
      // A space is part of the query while searching.
      if (event.target !== search.value) {
        event.preventDefault();
        toggle();
      }

      break;
    case 'Escape':
      if (open.value) {
        // Keep an enclosing modal open.
        event.preventDefault();
        event.stopPropagation();
        close();
      }

      break;
    case 'Tab':
      close(false);
      break;
    default:
      if (event.target !== search.value && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        typeahead(event.key);
      }
  }
}

/**
 * Place the list under the trigger (above it when there is more room there) with fixed coordinates.
 * The list is a manual popover in the top layer, so no scroll container clips it and it shows above
 * a modal dialog the select sits in. `inset` and `margin` undo the centring popovers get by default.
 */
function position(): void {
  if (!root.value) {
    return;
  }

  const rect = root.value.getBoundingClientRect();
  const gap = 4;
  const cap = 320;
  const below = window.innerHeight - rect.bottom - gap;
  const above = rect.top - gap;
  const upward = below < Math.min(cap, 240) && above > below;
  const style: Record<string, string> = {
    inset: 'auto',
    margin: '0',
    left: `${Math.round(rect.left)}px`,
    width: `${Math.round(rect.width)}px`,
    maxHeight: `${Math.round(Math.max(160, Math.min(cap, upward ? above : below)))}px`,
  };

  if (upward) {
    style.bottom = `${Math.round(window.innerHeight - rect.top + gap)}px`;
  } else {
    style.top = `${Math.round(rect.bottom + gap)}px`;
  }

  menuStyle.value = style;
}

function onPointerDown(event: PointerEvent): void {
  const target = event.target as Node;

  if (!root.value?.contains(target) && !menu.value?.contains(target)) {
    close(false);
  }
}

function track(on: boolean): void {
  if (on) {
    window.addEventListener('scroll', position, true);
    window.addEventListener('resize', position);
    document.addEventListener('pointerdown', onPointerDown, true);
  } else {
    window.removeEventListener('scroll', position, true);
    window.removeEventListener('resize', position);
    document.removeEventListener('pointerdown', onPointerDown, true);
  }
}

watch(open, async (value) => {
  track(value);

  if (!value) {
    query.value = '';

    return;
  }

  query.value = '';
  active.value = selected.value ? filtered.value.indexOf(selected.value) : enabledFrom(0, 1);
  position();
  await nextTick();
  showInTopLayer(menu.value);

  if (showSearch.value) {
    search.value?.focus();
  }

  document.getElementById(optionId(active.value))?.scrollIntoView({ block: 'nearest' });
});

watch(query, () => (active.value = enabledFrom(0, 1)));

watch(active, (index) => {
  if (open.value) {
    nextTick(() => document.getElementById(optionId(index))?.scrollIntoView({ block: 'nearest' }));
  }
});

watch(
  () => props.disabled,
  (value) => value && close(false),
);

onBeforeUnmount(() => {
  track(false);
  clearTimeout(typedTimer);
});
</script>

<template>
  <div ref="root" class="relative" data-fd-component="select">
    <button
      :id="triggerId"
      ref="trigger"
      type="button"
      role="combobox"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="listId"
      :aria-activedescendant="open && !showSearch && active >= 0 ? optionId(active) : undefined"
      :aria-required="field?.required.value || undefined"
      :aria-invalid="field?.invalid.value || undefined"
      :aria-describedby="field?.describedBy.value"
      :aria-label="ariaLabel"
      :disabled="disabled"
      :class="[controlBase, controlSizes[size], 'flex items-center gap-2 pr-3 text-left cursor-pointer']"
      @click="toggle"
      @keydown="onKeydown"
    >
      <span :class="['min-w-0 flex-1 truncate', selected ? '' : 'text-(--fd-ui-input-placeholder)']">
        {{ selected?.label ?? placeholder ?? __('Select an option…') }}
      </span>
      <Icon
        icon="chevron-down"
        :size="18"
        :class="['shrink-0 text-ui-muted transition-transform duration-(--fd-ui-duration)', open ? 'rotate-180' : '']"
      />
    </button>

    <div
        v-if="open"
        ref="menu"
        popover="manual"
        :style="menuStyle"
        class="fixed flex flex-col overflow-hidden rounded-lg p-0 border border-(--fd-ui-input-border) bg-(--fd-ui-input-bg) text-(--fd-ui-input-text) shadow-lg animate-fd-fade-in"
        data-fd-component="select"
      >
        <div v-if="showSearch" class="shrink-0 border-b border-(--fd-ui-input-border) p-2">
          <input
            ref="search"
            v-model="query"
            type="text"
            role="searchbox"
            autocomplete="off"
            :aria-controls="listId"
            :aria-activedescendant="active >= 0 ? optionId(active) : undefined"
            :aria-label="__('Search options')"
            :placeholder="__('Search…')"
            :class="[controlBase, controlSizes.sm]"
            @keydown="onKeydown"
          />
        </div>

        <ul :id="listId" role="listbox" :aria-labelledby="triggerId" class="min-h-0 flex-1 overflow-y-auto p-1">
          <li v-if="filtered.length === 0" class="px-3 py-2 text-theme-sm text-ui-muted">{{ __('No options found') }}</li>
          <li
            v-for="(option, index) in filtered"
            :id="optionId(index)"
            :key="option.value"
            role="option"
            :aria-selected="option.value === model"
            :aria-disabled="option.disabled || undefined"
            :class="[
              'flex items-center gap-2 rounded-lg px-3 py-2 text-theme-sm transition-colors',
              option.disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
              index === active ? 'bg-ui-surface-muted' : '',
            ]"
            @mouseenter="option.disabled || (active = index)"
            @mousedown.prevent
            @click="choose(option)"
          >
            <span class="min-w-0 flex-1">
              <span :class="['block truncate', option.value === model ? 'font-semibold text-ui-primary' : '']">{{ option.label }}</span>
              <span v-if="option.meta" class="block truncate text-theme-xs text-ui-muted">{{ option.meta }}</span>
            </span>
            <Icon v-if="option.value === model" icon="check" :size="16" class="shrink-0 text-ui-primary" />
          </li>
        </ul>
      </div>
  </div>
</template>
