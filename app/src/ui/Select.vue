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
  <div ref="root" class="fd:relative" data-fd-component="select">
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
      :class="[controlBase, controlSizes[size], 'fd:flex fd:items-center fd:gap-2 fd:pr-3 fd:text-left fd:cursor-pointer']"
      @click="toggle"
      @keydown="onKeydown"
    >
      <span :class="['fd:min-w-0 fd:flex-1 fd:truncate', selected ? '' : 'fd:text-(--fd-ui-input-placeholder)']">
        {{ selected?.label ?? placeholder ?? __('Select an option…') }}
      </span>
      <Icon
        icon="chevron-down"
        :size="18"
        :class="['fd:shrink-0 fd:text-ui-muted fd:transition-transform fd:duration-(--fd-ui-duration)', open ? 'fd:rotate-180' : '']"
      />
    </button>

    <div
        v-if="open"
        ref="menu"
        popover="manual"
        :style="menuStyle"
        class="fd:fixed fd:flex fd:flex-col fd:overflow-hidden fd:rounded-lg fd:p-0 fd:border fd:border-(--fd-ui-input-border) fd:bg-(--fd-ui-input-bg) fd:text-(--fd-ui-input-text) fd:shadow-lg fd:animate-fd-fade-in"
        data-fd-component="select"
      >
        <div v-if="showSearch" class="fd:shrink-0 fd:border-b fd:border-(--fd-ui-input-border) fd:p-2">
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

        <ul :id="listId" role="listbox" :aria-labelledby="triggerId" class="fd:min-h-0 fd:flex-1 fd:relative fd:overflow-y-auto fd:p-1">
          <li v-if="filtered.length === 0" class="fd:px-3 fd:py-2 fd:text-theme-sm fd:text-ui-muted">{{ __('No options found') }}</li>
          <li
            v-for="(option, index) in filtered"
            :id="optionId(index)"
            :key="option.value"
            role="option"
            :aria-selected="option.value === model"
            :aria-disabled="option.disabled || undefined"
            :class="[
              'fd:flex fd:items-center fd:gap-2 fd:rounded-lg fd:px-3 fd:py-2 fd:text-theme-sm fd:transition-colors',
              option.disabled ? 'fd:cursor-not-allowed fd:opacity-50' : 'fd:cursor-pointer',
              index === active ? 'fd:bg-ui-surface-muted' : '',
            ]"
            @mouseenter="option.disabled || (active = index)"
            @mousedown.prevent
            @click="choose(option)"
          >
            <span class="fd:min-w-0 fd:flex-1">
              <span :class="['fd:block fd:truncate', option.value === model ? 'fd:font-semibold fd:text-ui-primary' : '']">{{ option.label }}</span>
              <span v-if="option.meta" class="fd:block fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ option.meta }}</span>
            </span>
            <Icon v-if="option.value === model" icon="check" :size="16" class="fd:shrink-0 fd:text-ui-primary" />
          </li>
        </ul>
      </div>
  </div>
</template>
