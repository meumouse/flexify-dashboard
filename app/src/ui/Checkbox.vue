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
  <label :for="id" class="flex cursor-pointer items-start gap-3 has-disabled:cursor-not-allowed has-disabled:opacity-60" data-fd-component="checkbox">
    <span class="relative mt-0.5 inline-flex size-5 shrink-0">
      <input
        :id="id"
        v-model="model"
        type="checkbox"
        :disabled="disabled"
        :required="field?.required.value || undefined"
        :aria-invalid="field?.invalid.value || undefined"
        :aria-describedby="field?.describedBy.value"
        class="peer m-0 size-5 cursor-pointer appearance-none shadow-none before:hidden rounded-lg border border-(--fd-ui-input-border) bg-(--fd-ui-input-bg) transition-colors aria-invalid:border-ui-danger checked:border-ui-primary checked:bg-ui-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-primary"
      />
      <!-- A stroked tick, not the filled icon: the bold rounded mark is what reads at 20px. -->
      <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" class="pointer-events-none absolute inset-0 m-auto hidden size-3.5 text-ui-primary-contrast peer-checked:block">
        <path d="M4 10.5l4 4L16 6" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </span>
    <span v-if="label || description || $slots.default" class="flex flex-col">
      <span class="text-theme-sm text-ui-text"><slot>{{ label }}</slot></span>
      <span v-if="description" class="text-theme-xs text-ui-muted">{{ description }}</span>
    </span>
  </label>
</template>
