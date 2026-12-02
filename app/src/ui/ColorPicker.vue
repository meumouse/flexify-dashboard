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
  <div class="flex items-center gap-2" data-fd-component="color-picker">
    <input
      type="color"
      :value="swatch"
      :disabled="disabled"
      :aria-label="model"
      class="size-10 shrink-0 cursor-pointer rounded-lg border border-(--fd-ui-input-border) bg-(--fd-ui-input-bg) p-1"
      @input="model = ($event.target as HTMLInputElement).value"
    />
    <input
      :id="inputId"
      v-model.lazy="model"
      type="text"
      :disabled="disabled"
      spellcheck="false"
      :aria-describedby="field?.describedBy.value"
      class="h-10 w-32 rounded-lg border border-(--fd-ui-input-border) bg-(--fd-ui-input-bg) px-3 font-mono text-theme-xs text-(--fd-ui-input-text) focus:outline-none focus:border-2 focus:border-(--fd-ui-input-focus-border) focus:shadow-none"
    />
  </div>
</template>
