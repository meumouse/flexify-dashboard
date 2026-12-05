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
      'fd:relative fd:inline-flex fd:h-6 fd:w-11 fd:shrink-0 fd:items-center fd:rounded-full fd:transition-colors fd:duration-(--fd-ui-duration)',
      'fd:focus-visible:outline-2 fd:focus-visible:outline-offset-2 fd:focus-visible:outline-ui-primary fd:disabled:cursor-not-allowed fd:disabled:opacity-60',
      model ? 'fd:bg-ui-primary' : 'fd:bg-(--fd-ui-switch-off-bg,var(--fd-ui-color-border))',
    ]"
    data-fd-component="switch"
    @click="model = !model"
  >
    <span
      :class="[
        'fd:inline-block fd:size-5 fd:rounded-full fd:bg-white fd:shadow fd:transition-transform fd:duration-(--fd-ui-duration)',
        model ? 'fd:translate-x-5.5' : 'fd:translate-x-0.5',
      ]"
    />
  </button>
</template>
