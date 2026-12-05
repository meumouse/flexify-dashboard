<script setup lang="ts">
import { computed } from 'vue';
import Icon from '@/ui/icons/Icon.vue';
import type { IconRef } from '@/ui/icons/types';
import { controlBase, controlSizes, useFieldContext, type ControlSize } from './form';

const model = defineModel<string | number>({ default: '' });

const props = withDefaults(
  defineProps<{
    type?: 'text' | 'email' | 'tel' | 'url' | 'number' | 'password' | 'search' | 'time';
    placeholder?: string;
    autocomplete?: string;
    size?: ControlSize;
    icon?: IconRef | string;
    disabled?: boolean;
    readonly?: boolean;
    min?: number | string;
    max?: number | string;
    step?: number | string;
    maxlength?: number;
    minlength?: number;
    /** Virtual keyboard on phones (`numeric` for card numbers and codes). */
    inputmode?: 'text' | 'numeric' | 'decimal' | 'tel' | 'email' | 'url' | 'search' | 'none';
    /** Label of the Enter key on phone keyboards. */
    enterkeyhint?: 'enter' | 'done' | 'go' | 'next' | 'previous' | 'search' | 'send';
    /** Stable field name: browsers and password managers need it (or a stable id) to autofill. */
    name?: string;
    /** `false` for user names and codes, which must not be corrected or capitalized. */
    spellcheck?: boolean;
    autocapitalize?: 'off' | 'none' | 'on' | 'sentences' | 'words' | 'characters';
    /** Id override when used outside FormField. */
    id?: string;
    /** Accessible name when there is no visible label (FormField). */
    ariaLabel?: string;
      /** Focus the field when it appears; in a dialog, the field the dialog opens on. */
    autofocus?: boolean;
  }>(),
  {
    type: 'text',
    placeholder: undefined,
    autocomplete: undefined,
    size: 'md',
    icon: undefined,
    disabled: false,
    readonly: false,
    min: undefined,
    max: undefined,
    step: undefined,
    maxlength: undefined,
    minlength: undefined,
    inputmode: undefined,
    enterkeyhint: undefined,
    name: undefined,
    spellcheck: undefined,
    autocapitalize: undefined,
    id: undefined,
    ariaLabel: undefined,
    autofocus: false,
  },
);

const field = useFieldContext();
const inputId = computed(() => props.id ?? field?.id);
</script>

<template>
  <div class="fd:relative" data-fd-component="input">
    <Icon v-if="icon" :icon="icon" :size="18" class="fd:pointer-events-none fd:absolute fd:left-3 fd:top-1/2 fd:-translate-y-1/2 fd:text-ui-muted" />
    <input
      :id="inputId"
      v-model="model"
      :type="type"
      :placeholder="placeholder"
      :autocomplete="autocomplete"
      :disabled="disabled"
      :readonly="readonly"
      :min="min"
      :max="max"
      :step="step"
      :maxlength="maxlength"
      :minlength="minlength"
      :inputmode="inputmode"
      :enterkeyhint="enterkeyhint"
      :name="name"
      :spellcheck="spellcheck"
      :autocapitalize="autocapitalize"
      :required="field?.required.value || undefined"
      :aria-invalid="field?.invalid.value || undefined"
      :aria-describedby="field?.describedBy.value"
      :aria-label="ariaLabel"
      :autofocus="autofocus"
      :class="[controlBase, controlSizes[size], icon ? 'fd:pl-10' : '', $slots.end ? 'fd:pr-11' : '']"
    />
    <div v-if="$slots.end" class="fd:absolute fd:right-1 fd:top-1/2 fd:-translate-y-1/2">
      <slot name="end" />
    </div>
  </div>
</template>
