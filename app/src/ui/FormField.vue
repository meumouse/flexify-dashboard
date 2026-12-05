<script setup lang="ts">
import { computed, provide, useId } from 'vue';
import { fieldKey } from './form';

const props = withDefaults(
  defineProps<{
    label?: string;
    hint?: string;
    error?: string;
    required?: boolean;
    /** Use a <fieldset>/<legend> (radio groups, checkbox lists). */
    group?: boolean;
    /** Label beside the control instead of above it (switches, admin rows). */
    inline?: boolean;
  }>(),
  { label: '', hint: '', error: '', required: false, group: false, inline: false },
);

const id = `fd-field-${useId()}`;
const hintId = `${id}-hint`;
const errorId = `${id}-error`;

provide(fieldKey, {
  id,
  describedBy: computed(() => [props.hint ? hintId : '', props.error ? errorId : ''].filter(Boolean).join(' ') || undefined),
  invalid: computed(() => !!props.error),
  required: computed(() => props.required),
});
</script>

<template>
  <component
    :is="group ? 'fieldset' : 'div'"
    :class="inline ? 'fd:flex fd:items-start fd:justify-between fd:gap-4' : 'fd:flex fd:flex-col fd:gap-1.5'"
    data-fd-component="form-field"
  >
    <component
      :is="group ? 'legend' : 'label'"
      v-if="label"
      :id="`${id}-label`"
      :for="group ? undefined : id"
      class="fd:text-theme-sm fd:font-medium fd:text-(--fd-ui-input-label)"
    >
      {{ label }}<span v-if="required" class="fd:text-ui-danger" aria-hidden="true"> *</span>
    </component>
    <div :class="inline ? 'fd:shrink-0' : ''">
      <slot :id="id" />
    </div>
    <p v-if="hint && !inline" :id="hintId" class="fd:text-theme-xs fd:text-ui-muted">{{ hint }}</p>
    <!-- Not a live region: forms move the focus to the first invalid field (focusFirstInvalid), which reads it. -->
    <p v-if="error" :id="errorId" class="fd:text-theme-xs fd:text-ui-danger">{{ error }}</p>
  </component>
</template>
