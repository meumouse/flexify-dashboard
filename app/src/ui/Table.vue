<script setup lang="ts" generic="Row extends Record<string, any>">
import { useId } from 'vue';
import { errorMessage } from '@/core/errors';
import Notice from './Notice.vue';
import Skeleton from './Skeleton.vue';

export interface TableColumn {
  key: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  /** Hidden in the stacked phone layout (still in the table). */
  hideOnMobile?: boolean;
  /** Visually hidden header (action columns). */
  srOnly?: boolean;
}

withDefaults(
  defineProps<{
    columns: TableColumn[];
    rows: Row[];
    rowKey: keyof Row & string;
    loading?: boolean;
    caption?: string;
    /**
     * Why the rows could not be read (a query's `error`). It is said above the table, and with no
     * rows it takes the place of the empty state: a failed load is not an empty list.
     */
    error?: unknown;
    /**
     * A table inside a card (TailAdmin's "Recent Orders"): the header in plain case with no band
     * behind it, and the first and last columns flush with the card's padding.
     */
    plain?: boolean;
  }>(),
  { loading: false, caption: '', error: undefined, plain: false },
);

defineSlots<{
  [key: `cell-${string}`]: (props: { row: Row; value: unknown }) => unknown;
  empty?: () => unknown;
}>();

const align = { left: 'text-left', right: 'text-right', center: 'text-center' } as const;
const captionId = `fd-table-${useId()}-caption`;
</script>

<template>
  <div data-fd-component="table">
    <Notice v-if="error" tone="error" class="mb-4">{{ errorMessage(error) }}</Notice>

    <!-- Wide screens: a real table. Its scroll box takes the keyboard focus (arrows scroll it) and, named by the caption, is a region. -->
    <div
      class="hidden overflow-x-auto rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-primary @3xl:block"
      tabindex="0"
      :role="caption ? 'region' : undefined"
      :aria-labelledby="caption ? captionId : undefined"
    >
      <table class="w-full text-theme-sm">
        <caption v-if="caption" :id="captionId" class="sr-only">{{ caption }}</caption>
        <thead :class="plain ? 'border-t border-(--fd-ui-table-row-border)' : 'bg-(--fd-ui-table-header-bg)'">
          <tr>
            <th
              v-for="column in columns"
              :key="column.key"
              scope="col"
              :class="[
                'py-3 text-theme-xs font-medium text-(--fd-ui-table-header-text)',
                plain ? 'px-3 first:ps-0 last:pe-0' : 'px-4 uppercase tracking-wide',
                align[column.align ?? 'left'],
                // A column with no visible header holds a control (a checkbox, a row menu). Left to
                // the automatic layout it takes a share of the spare width, and that gap pushes the
                // next column away from where the reader expects it to start.
                column.srOnly ? 'w-px' : '',
              ]"
            >
              <span :class="column.srOnly ? 'sr-only' : ''">{{ column.label }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <template v-if="loading">
            <tr v-for="index in 3" :key="index" class="border-t border-(--fd-ui-table-row-border)">
              <td v-for="column in columns" :key="column.key" :class="['py-4', plain ? 'px-3 first:ps-0 last:pe-0' : 'px-4']"><Skeleton /></td>
            </tr>
          </template>
          <tr
            v-for="row in rows"
            v-else
            :key="String(row[rowKey])"
            class="border-t border-(--fd-ui-table-row-border) transition-colors hover:bg-(--fd-ui-table-row-hover-bg)"
          >
            <td v-for="column in columns" :key="column.key" :class="['py-3 align-middle', plain ? 'px-3 first:ps-0 last:pe-0' : 'px-4', align[column.align ?? 'left']]">
              <slot :name="`cell-${column.key}`" :row="row" :value="row[column.key]">{{ row[column.key] }}</slot>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Phones: one stacked block per row. -->
    <ul class="defer-offscreen flex flex-col [--fd-defer-size:9rem] @3xl:hidden">
      <template v-if="loading">
        <li v-for="index in 3" :key="index" class="border-t border-(--fd-ui-table-row-border) p-4 first:border-t-0"><Skeleton :lines="3" /></li>
      </template>
      <li v-for="row in rows" v-else :key="String(row[rowKey])" class="flex flex-col gap-2 border-t border-(--fd-ui-table-row-border) p-4 first:border-t-0">
        <template v-for="column in columns" :key="column.key">
          <div v-if="!column.hideOnMobile" class="flex items-center justify-between gap-4 text-theme-sm">
            <span v-if="!column.srOnly" class="shrink-0 text-ui-muted">{{ column.label }}</span>
            <!-- min-w-0: without it a flex item is never narrower than its content, and a long value (a post
                 title) pushes the card past the screen instead of being cut short by its own truncate. -->
            <span :class="column.srOnly ? 'w-full min-w-0' : 'min-w-0 text-right'">
              <slot :name="`cell-${column.key}`" :row="row" :value="row[column.key]">{{ row[column.key] }}</slot>
            </span>
          </div>
        </template>
      </li>
    </ul>

    <div v-if="!loading && !error && rows.length === 0"><slot name="empty" /></div>
  </div>
</template>
