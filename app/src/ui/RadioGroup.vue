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
  <div :class="['flex gap-3', inline ? 'flex-row flex-wrap' : 'flex-col']" role="radiogroup" data-fd-component="radio-group">
    <label
      v-for="option in options"
      :key="option.value"
      class="flex cursor-pointer items-start gap-3 has-disabled:cursor-not-allowed has-disabled:opacity-60"
    >
      <input
        v-model="model"
        type="radio"
        :name="name"
        :value="option.value"
        :disabled="disabled"
        class="mt-0.5 size-5 shrink-0 cursor-pointer rounded-full border border-(--fd-ui-input-border) bg-(--fd-ui-input-bg) transition-colors checked:border-[6px] checked:border-ui-primary appearance-none shadow-none before:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-primary"
      />
      <img v-if="option.image" :src="option.image" alt="" width="32" height="32" loading="lazy" class="size-8 shrink-0 rounded-lg bg-ui-surface-muted" />
      <span class="flex flex-col">
        <span class="flex flex-wrap items-center gap-2">
          <span class="text-theme-sm text-ui-text">{{ option.label }}</span>
          <Badge v-if="option.badge" tone="success">{{ option.badge }}</Badge>
        </span>
        <span v-if="option.description" class="text-theme-xs text-ui-muted">{{ option.description }}</span>
      </span>
    </label>
  </div>
</template>
