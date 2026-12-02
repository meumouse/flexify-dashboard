<script setup lang="ts">
import { computed, ref } from 'vue';
import { __, _n, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Icon from '@/ui/icons/Icon.vue';
import Pagination from '@/ui/Pagination.vue';
import Select from '@/ui/Select.vue';
import SidePanel from './SidePanel.vue';

/** A filter in use, shown as a chip that removes it. */
export interface ActiveFilter {
	key: string;
	label: string;
}

/**
 * The frame of a list screen: status tabs, search, the filters (in a side panel, a sheet on phones),
 * the chips of the filters in use, a selection bar with the bulk actions, the table, and pagination
 * with the page size.
 *
 * Slots: `tabs`, `search`, `tools` (buttons next to the filters), `filters` (the filter controls),
 * `notice` (a line above the table), `bulk` (actions for the selection), default (the table).
 */
const props = withDefaults(
	defineProps<{
		activeFilters?: ActiveFilter[];
		/** Rows selected, for the selection bar. */
		selected?: number;
		/** A refetch is running behind what is shown. */
		busy?: boolean;
		/** Pagination; `0` hides it (a board, a list without pages). */
		totalPages?: number;
		total?: number;
		page?: number;
		perPage?: number;
	}>(),
	{ activeFilters: () => [], selected: 0, busy: false, totalPages: 0, total: 0, page: 1, perPage: 20 },
);

const emit = defineEmits<{
	'remove-filter': [key: string];
	'clear-filters': [];
	'clear-selection': [];
	'update:page': [page: number];
	'update:perPage': [perPage: number];
}>();

const filtersOpen = ref(false);

const pageModel = computed({ get: () => props.page, set: (value: number) => emit('update:page', value) });

const perPageOptions = [10, 20, 50, 100].map((value) => ({ value: String(value), label: sprintf(__('%d per page'), value) }));
</script>

<template>
	<Card flush tag="div" class="@container" data-fd-component="list-panel">
		<div class="flex flex-col gap-3 p-4 @3xl:px-5">
			<slot name="tabs" />
			<div class="flex flex-wrap items-center gap-2">
				<div class="w-full @xl:w-auto @xl:min-w-72 @xl:flex-1 @3xl:max-w-sm"><slot name="search" /></div>
				<div class="flex flex-wrap items-center gap-2 @xl:ms-auto">
					<Button v-if="$slots.filters" variant="outline" icon="filter" @click="filtersOpen = true">
						{{ __('Filters') }}
						<span v-if="activeFilters.length" class="rounded-full bg-ui-primary px-1.5 text-theme-xs text-ui-primary-contrast">{{ activeFilters.length }}</span>
					</Button>
					<slot name="tools" />
				</div>
			</div>
			<ul v-if="activeFilters.length" class="flex flex-wrap items-center gap-2" :aria-label="__('Filters in use')">
				<li v-for="filter in activeFilters" :key="filter.key">
					<button
						type="button"
						class="inline-flex min-h-8 items-center gap-1 rounded-full border border-ui-border bg-ui-surface-muted py-1 ps-3 pe-2 text-theme-xs text-ui-text hover:border-ui-primary"
						:aria-label="sprintf(__('Remove filter: %s'), filter.label)"
						@click="emit('remove-filter', filter.key)"
					>
						{{ filter.label }}
						<Icon icon="x" :size="14" />
					</button>
				</li>
				<li>
					<Button variant="ghost" size="sm" @click="emit('clear-filters')">{{ __('Clear filters') }}</Button>
				</li>
			</ul>
		</div>

		<slot name="notice" />

		<div
			v-if="selected > 0"
			class="flex flex-wrap items-center gap-2 border-y border-ui-border bg-ui-surface-muted px-4 py-2 @3xl:px-5"
			role="region"
			:aria-label="__('Bulk actions')"
		>
			<span class="text-theme-sm font-medium text-ui-text">{{ sprintf(_n('%d selected', '%d selected', selected), selected) }}</span>
			<slot name="bulk" />
			<Button variant="ghost" size="sm" class="ms-auto" @click="emit('clear-selection')">{{ __('Clear selection') }}</Button>
		</div>

		<div :aria-busy="busy || undefined" :class="['border-t border-ui-border transition-opacity', busy ? 'opacity-70' : '']">
			<slot />
		</div>

		<template v-if="totalPages > 0" #footer>
			<div class="flex w-full flex-wrap items-center justify-between gap-3">
				<p class="text-theme-sm text-ui-muted">{{ sprintf(_n('%s item', '%s items', total), total.toLocaleString()) }}</p>
				<Pagination v-model="pageModel" :total-pages="totalPages" />
				<div class="w-40">
					<Select
						:model-value="String(perPage)"
						:options="perPageOptions"
						:aria-label="__('Items per page')"
						size="sm"
						@update:model-value="emit('update:perPage', Number($event))"
					/>
				</div>
			</div>
		</template>
	</Card>

	<SidePanel v-if="$slots.filters" v-model:open="filtersOpen" :title="__('Filters')" width="min(24rem, 92vw)">
		<div class="flex flex-col gap-4"><slot name="filters" /></div>
		<template #footer>
			<Button variant="ghost" @click="emit('clear-filters')">{{ __('Clear filters') }}</Button>
			<Button @click="filtersOpen = false">{{ __('Show results') }}</Button>
		</template>
	</SidePanel>
</template>
