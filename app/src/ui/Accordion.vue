<script setup lang="ts">
import { useId } from 'vue';
import Icon from '@/ui/icons/Icon.vue';

const open = defineModel<boolean>('open', { default: false });

defineProps<{ title: string; description?: string }>();

const id = `ag-accordion-${useId()}`;
</script>

<template>
  <div class="border-b border-ui-border last:border-b-0" data-fd-component="accordion">
    <h3>
      <button
        type="button"
        :aria-expanded="open"
        :aria-controls="id"
        class="flex w-full items-center justify-between gap-3 py-4 text-left focus-visible:outline-2 focus-visible:outline-ui-primary"
        @click="open = !open"
      >
        <span class="flex flex-col">
          <span class="text-theme-sm font-medium text-ui-text">{{ title }}</span>
          <span v-if="description" class="text-theme-xs text-ui-muted">{{ description }}</span>
        </span>
        <Icon icon="chevron-down" :size="20" :class="['text-ui-muted transition-transform duration-(--fd-ui-duration)', open ? 'rotate-180' : '']" />
      </button>
    </h3>
    <div v-show="open" :id="id" class="pb-4">
      <slot />
    </div>
  </div>
</template>
