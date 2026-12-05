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
	<Card flush tag="div" class="fd:@container" data-fd-component="list-panel">
		<div class="fd:flex fd:flex-col fd:gap-3 fd:p-4 fd:@3xl:px-5">
			<slot name="tabs" />
			<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-2">
				<div class="fd:w-full fd:@xl:w-auto fd:@xl:min-w-72 fd:@xl:flex-1 fd:@3xl:max-w-sm"><slot name="search" /></div>
				<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-2 fd:@xl:ms-auto">
					<Button v-if="$slots.filters" variant="outline" icon="filter" @click="filtersOpen = true">
						{{ __('Filters') }}
						<span v-if="activeFilters.length" class="fd:rounded-full fd:bg-ui-primary fd:px-1.5 fd:text-theme-xs fd:text-ui-primary-contrast">{{ activeFilters.length }}</span>
					</Button>
					<slot name="tools" />
				</div>
			</div>
			<ul v-if="activeFilters.length" class="fd:flex fd:flex-wrap fd:items-center fd:gap-2" :aria-label="__('Filters in use')">
				<li v-for="filter in activeFilters" :key="filter.key">
					<button
						type="button"
						class="fd:inline-flex fd:min-h-8 fd:items-center fd:gap-1 fd:rounded-full fd:border fd:border-ui-border fd:bg-ui-surface-muted fd:py-1 fd:ps-3 fd:pe-2 fd:text-theme-xs fd:text-ui-text fd:hover:border-ui-primary"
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
			class="fd:flex fd:flex-wrap fd:items-center fd:gap-2 fd:border-y fd:border-ui-border fd:bg-ui-surface-muted fd:px-4 fd:py-2 fd:@3xl:px-5"
			role="region"
			:aria-label="__('Bulk actions')"
		>
			<span class="fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ sprintf(_n('%d selected', '%d selected', selected), selected) }}</span>
			<slot name="bulk" />
			<Button variant="ghost" size="sm" class="fd:ms-auto" @click="emit('clear-selection')">{{ __('Clear selection') }}</Button>
		</div>

		<div :aria-busy="busy || undefined" :class="['fd:border-t fd:border-ui-border fd:transition-opacity', busy ? 'fd:opacity-70' : '']">
			<slot />
		</div>

		<template v-if="totalPages > 0" #footer>
			<div class="fd:flex fd:w-full fd:flex-wrap fd:items-center fd:justify-between fd:gap-3">
				<p class="fd:text-theme-sm fd:text-ui-muted">{{ sprintf(_n('%s item', '%s items', total), total.toLocaleString()) }}</p>
				<Pagination v-model="pageModel" :total-pages="totalPages" />
				<div class="fd:w-40">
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
		<div class="fd:flex fd:flex-col fd:gap-4"><slot name="filters" /></div>
		<template #footer>
			<Button variant="ghost" @click="emit('clear-filters')">{{ __('Clear filters') }}</Button>
			<Button @click="filtersOpen = false">{{ __('Show results') }}</Button>
		</template>
	</SidePanel>
</template>
