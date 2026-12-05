<script setup lang="ts">
import { computed } from 'vue';
import IconButton from './IconButton.vue';
import { __, sprintf } from '@/core/i18n';

const page = defineModel<number>({ required: true });

const props = defineProps<{ totalPages: number }>();

/** Page numbers with gaps (0) around the current page: 1 … 4 5 6 … 12. */
const pages = computed(() => {
  const total = props.totalPages;
  const current = page.value;
  const set = new Set([1, total, current - 1, current, current + 1].filter((n) => n >= 1 && n <= total));
  const sorted = [...set].sort((a, b) => a - b);
  const result: number[] = [];

  sorted.forEach((n, index) => {
    if (index > 0 && n - sorted[index - 1] > 1) {
      result.push(0);
    }

    result.push(n);
  });

  return result;
});
</script>

<template>
  <nav v-if="totalPages > 1" :aria-label="__('Pagination')" class="fd:flex fd:items-center fd:justify-center fd:gap-1" data-fd-component="pagination">
    <IconButton icon="chevron-left" :label="__('Previous page')" size="sm" :disabled="page <= 1" @click="page--" />
    <template v-for="(n, index) in pages" :key="`${n}-${index}`">
      <span v-if="n === 0" class="fd:px-1 fd:text-ui-muted" aria-hidden="true">…</span>
      <button
        v-else
        type="button"
        :aria-current="n === page ? 'page' : undefined"
        :aria-label="sprintf(__('Page %d'), n)"
        :class="[
          'fd:inline-flex fd:size-8 fd:items-center fd:justify-center fd:rounded-lg fd:text-theme-sm fd:transition-colors',
          n === page ? 'fd:bg-ui-primary fd:text-ui-primary-contrast' : 'fd:text-ui-muted fd:hover:bg-ui-surface-muted fd:hover:text-ui-text',
        ]"
        @click="page = n"
      >
        {{ n }}
      </button>
    </template>
    <IconButton icon="chevron-right" :label="__('Next page')" size="sm" :disabled="page >= totalPages" @click="page++" />
  </nav>
</template>
