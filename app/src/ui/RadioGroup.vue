<script setup lang="ts">
import { useId } from 'vue';
import Badge from './Badge.vue';

export interface RadioOption {
  value: string;
  label: string;
  description?: string;
  /** Short tag next to the label, e.g. "Recommended". */
  badge?: string;
  /** A small picture of the choice (an avatar style), shown before the label. */
  image?: string;
}

const model = defineModel<string>({ default: '' });

withDefaults(defineProps<{ options: RadioOption[]; inline?: boolean; disabled?: boolean }>(), { inline: false, disabled: false });

const name = `fd-radio-${useId()}`;
</script>

<template>
  <div :class="['fd:flex fd:gap-3', inline ? 'fd:flex-row fd:flex-wrap' : 'fd:flex-col']" role="radiogroup" data-fd-component="radio-group">
    <label
      v-for="option in options"
      :key="option.value"
      class="fd:flex fd:cursor-pointer fd:items-start fd:gap-3 fd:has-disabled:cursor-not-allowed fd:has-disabled:opacity-60"
    >
      <input
        v-model="model"
        type="radio"
        :name="name"
        :value="option.value"
        :disabled="disabled"
        class="fd:mt-0.5 fd:size-5 fd:shrink-0 fd:cursor-pointer fd:rounded-full fd:border fd:border-(--fd-ui-input-border) fd:bg-(--fd-ui-input-bg) fd:transition-colors fd:checked:border-[6px] fd:checked:border-ui-primary fd:appearance-none fd:shadow-none fd:before:hidden fd:focus-visible:outline-2 fd:focus-visible:outline-offset-2 fd:focus-visible:outline-ui-primary"
      />
      <img v-if="option.image" :src="option.image" alt="" width="32" height="32" loading="lazy" class="fd:size-8 fd:shrink-0 fd:rounded-lg fd:bg-ui-surface-muted" />
      <span class="fd:flex fd:flex-col">
        <span class="fd:flex fd:flex-wrap fd:items-center fd:gap-2">
          <span class="fd:text-theme-sm fd:text-ui-text">{{ option.label }}</span>
          <Badge v-if="option.badge" tone="success">{{ option.badge }}</Badge>
        </span>
        <span v-if="option.description" class="fd:text-theme-xs fd:text-ui-muted">{{ option.description }}</span>
      </span>
    </label>
  </div>
</template>
