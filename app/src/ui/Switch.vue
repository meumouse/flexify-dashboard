<script setup lang="ts">
import { computed } from 'vue';
import { useFieldContext } from './form';

const model = defineModel<boolean>({ default: false });

const props = withDefaults(defineProps<{ label?: string; disabled?: boolean; id?: string }>(), { label: undefined, disabled: false, id: undefined });

const field = useFieldContext();
const inputId = computed(() => props.id ?? field?.id);
</script>

<template>
  <button
    :id="inputId"
    type="button"
    role="switch"
    :aria-checked="model"
    :aria-label="label"
    :aria-describedby="field?.describedBy.value"
    :disabled="disabled"
    :class="[
      'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-(--fd-ui-duration)',
      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-primary disabled:cursor-not-allowed disabled:opacity-60',
      model ? 'bg-ui-primary' : 'bg-(--fd-ui-switch-off-bg,var(--fd-ui-color-border))',
    ]"
    data-fd-component="switch"
    @click="model = !model"
  >
    <span
      :class="[
        'inline-block size-5 rounded-full bg-white shadow transition-transform duration-(--fd-ui-duration)',
        model ? 'translate-x-5.5' : 'translate-x-0.5',
      ]"
    />
  </button>
</template>
