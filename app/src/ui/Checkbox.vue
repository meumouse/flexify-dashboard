<script setup lang="ts">
import { useId } from 'vue';
import Icon from '@/ui/icons/Icon.vue';
import { useFieldContext } from './form';

const model = defineModel<boolean>({ default: false });

withDefaults(defineProps<{ label?: string; description?: string; disabled?: boolean }>(), { label: '', description: '', disabled: false });

const id = `ag-checkbox-${useId()}`;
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
        class="peer m-0 size-5 cursor-pointer appearance-none shadow-none before:hidden rounded-sm border border-(--fd-ui-input-border) bg-(--fd-ui-input-bg) transition-colors aria-invalid:border-ui-danger checked:border-ui-primary checked:bg-ui-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-primary"
      />
      <Icon icon="check" :size="16" class="pointer-events-none absolute left-0.5 top-0.5 hidden text-ui-primary-contrast peer-checked:block" />
    </span>
    <span v-if="label || description || $slots.default" class="flex flex-col">
      <span class="text-theme-sm text-ui-text"><slot>{{ label }}</slot></span>
      <span v-if="description" class="text-theme-xs text-ui-muted">{{ description }}</span>
    </span>
  </label>
</template>
