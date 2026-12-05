<script setup lang="ts">
import { computed } from 'vue';
import { useFieldContext } from './form';

/** Hex color (#rrggbb) with a native swatch and a text field; the editor also accepts references. */
const model = defineModel<string>({ default: '#000000' });

const props = withDefaults(defineProps<{ disabled?: boolean; id?: string }>(), { disabled: false, id: undefined });

const field = useFieldContext();
const inputId = computed(() => props.id ?? field?.id);
const swatch = computed(() => (/^#[0-9a-f]{6}$/i.test(model.value) ? model.value : '#000000'));
</script>

<template>
  <div class="fd:flex fd:items-center fd:gap-2" data-fd-component="color-picker">
    <input
      type="color"
      :value="swatch"
      :disabled="disabled"
      :aria-label="model"
      class="fd:size-10 fd:shrink-0 fd:cursor-pointer fd:rounded-lg fd:border fd:border-(--fd-ui-input-border) fd:bg-(--fd-ui-input-bg) fd:p-1"
      @input="model = ($event.target as HTMLInputElement).value"
    />
    <input
      :id="inputId"
      v-model.lazy="model"
      type="text"
      :disabled="disabled"
      spellcheck="false"
      :aria-describedby="field?.describedBy.value"
      class="fd:h-10 fd:w-32 fd:rounded-lg fd:border fd:border-(--fd-ui-input-border) fd:bg-(--fd-ui-input-bg) fd:px-3 fd:font-mono fd:text-theme-xs fd:text-(--fd-ui-input-text) fd:focus:outline-none fd:focus:border-2 fd:focus:border-(--fd-ui-input-focus-border) fd:focus:shadow-none"
    />
  </div>
</template>
