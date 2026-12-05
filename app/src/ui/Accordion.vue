<script setup lang="ts">
import { useId } from 'vue';
import Icon from '@/ui/icons/Icon.vue';

const open = defineModel<boolean>('open', { default: false });

defineProps<{ title: string; description?: string }>();

const id = `fd-accordion-${useId()}`;
</script>

<template>
  <div class="fd:border-b fd:border-ui-border fd:last:border-b-0" data-fd-component="accordion">
    <h3>
      <button
        type="button"
        :aria-expanded="open"
        :aria-controls="id"
        class="fd:flex fd:w-full fd:items-center fd:justify-between fd:gap-3 fd:py-4 fd:text-left fd:focus-visible:outline-2 fd:focus-visible:outline-ui-primary"
        @click="open = !open"
      >
        <span class="fd:flex fd:flex-col">
          <span class="fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ title }}</span>
          <span v-if="description" class="fd:text-theme-xs fd:text-ui-muted">{{ description }}</span>
        </span>
        <Icon icon="chevron-down" :size="20" :class="['fd:text-ui-muted fd:transition-transform fd:duration-(--fd-ui-duration)', open ? 'fd:rotate-180' : '']" />
      </button>
    </h3>
    <div v-show="open" :id="id" class="fd:pb-4">
      <slot />
    </div>
  </div>
</template>
