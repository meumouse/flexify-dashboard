<script setup lang="ts">
import { useId } from 'vue';
import { useFieldContext } from './form';

const model = defineModel<boolean>({ default: false });

withDefaults(defineProps<{ label?: string; description?: string; disabled?: boolean }>(), { label: '', description: '', disabled: false });

const id = `fd-checkbox-${useId()}`;
/** Inside an FormField (a consent the form requires): its error describes the box and marks it invalid. */
const field = useFieldContext();
</script>

<template>
  <label :for="id" class="fd:flex fd:cursor-pointer fd:items-start fd:gap-3 fd:has-disabled:cursor-not-allowed fd:has-disabled:opacity-60" data-fd-component="checkbox">
    <span class="fd:relative fd:mt-0.5 fd:inline-flex fd:size-5 fd:shrink-0">
      <input
        :id="id"
        v-model="model"
        type="checkbox"
        :disabled="disabled"
        :required="field?.required.value || undefined"
        :aria-invalid="field?.invalid.value || undefined"
        :aria-describedby="field?.describedBy.value"
        class="fd:peer fd:m-0 fd:size-5 fd:cursor-pointer fd:appearance-none fd:shadow-none fd:before:hidden fd:rounded-lg fd:border fd:border-(--fd-ui-input-border) fd:bg-(--fd-ui-input-bg) fd:transition-colors fd:aria-invalid:border-ui-danger fd:checked:border-ui-primary fd:checked:bg-ui-primary fd:focus-visible:outline-2 fd:focus-visible:outline-offset-2 fd:focus-visible:outline-ui-primary"
      />
      <!-- A stroked tick, not the filled icon: the bold rounded mark is what reads at 20px. -->
      <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" class="fd:pointer-events-none fd:absolute fd:inset-0 fd:m-auto fd:hidden fd:size-3.5 fd:text-ui-primary-contrast fd:peer-checked:block">
        <path d="M4 10.5l4 4L16 6" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </span>
    <span v-if="label || description || $slots.default" class="fd:flex fd:flex-col">
      <span class="fd:text-theme-sm fd:text-ui-text"><slot>{{ label }}</slot></span>
      <span v-if="description" class="fd:text-theme-xs fd:text-ui-muted">{{ description }}</span>
    </span>
  </label>
</template>
