<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import { useConfirm } from '@/composables/useConfirm';
import FilterChips from '@/ui/FilterChips.vue';
import SearchBox from '@/ui/SearchBox.vue';
import { useRouteFilters } from '@/composables/useRouteFilters';
import { formatDate, formatDateTime } from '@/modules/users/users';
import Avatar from '@/ui/Avatar.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import DateRangePicker from '@/ui/DateRangePicker.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import Icon from '@/ui/icons/Icon.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Pagination from '@/ui/Pagination.vue';
import Select from '@/ui/Select.vue';
import StatTile from '@/ui/StatTile.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import { lookOf, subjectOf, userName } from './activity';
import { useActivities, useActivityCleanup, useActivityStats } from './api';

/**
 * The activity log: what happened on the site, with the filters the log itself says are worth
 * offering. On a phone each entry is a card and the filters fold under one button.
 */

const DEFAULTS = { search: '', action: 'all', object_type: 'all', user_id: '', date_from: '', date_to: '', page: 1, per_page: 25, orderby: 'created_at', order: 'desc' };

const confirm = useConfirm();
const { filters, setFilters } = useRouteFilters(DEFAULTS);
const activities = useActivities(filters);
const stats = useActivityStats(
	() => filters.value.date_from,
	() => filters.value.date_to,
);
const cleanup = useActivityCleanup();
const filtersOpen = ref(false);

const rows = computed(() => activities.data.value?.items ?? []);
const total = computed(() => activities.data.value?.total ?? 0);
const today = new Date().toISOString().slice(0, 10);

/** Any change to the filters goes back to the first page. */
function apply(patch: Partial<typeof DEFAULTS>): void {
	setFilters({ ...patch, page: patch.page ?? 1 });
}

const actionOptions = computed(() => [
	{ value: 'all', label: __('Any action') },
	...(stats.data.value?.actions ?? []).map((item) => ({ value: item.action, label: `${item.action} (${item.count})` })),
]);

const typeOptions = computed(() => [
	{ value: 'all', label: __('Anything') },
	...(stats.data.value?.object_types ?? []).map((item) => ({ value: item.object_type, label: `${item.object_type} (${item.count})` })),
]);

/** The people the log has entries for: picking anyone else could only show an empty list. */
const people = computed(() => (stats.data.value?.top_users ?? []).map((item) => ({ value: String(item.user_id), label: htmlToText(userName(item.user)) || `#${item.user_id}`, meta: String(item.count) })));
const personOptions = computed(() => [{ value: '', label: __('Anyone') }, ...people.value]);
const personName = (id: string) => people.value.find((person) => person.value === id)?.label ?? `#${id}`;

const sortOptions = [
	{ value: 'desc', label: __('Newest first') },
	{ value: 'asc', label: __('Oldest first') },
];

const chips = computed(() => [
	...(filters.value.action !== 'all' ? [{ key: 'action', label: sprintf(__('Action: %s'), filters.value.action), remove: () => apply({ action: 'all' }) }] : []),
	...(filters.value.object_type !== 'all' ? [{ key: 'type', label: sprintf(__('Type: %s'), filters.value.object_type), remove: () => apply({ object_type: 'all' }) }] : []),
	...(filters.value.user_id ? [{ key: 'user', label: sprintf(__('Person: %s'), personName(filters.value.user_id)), remove: () => apply({ user_id: '' }) }] : []),
	...(filters.value.date_from || filters.value.date_to
		? [{ key: 'date', label: `${formatDate(filters.value.date_from || null)} – ${formatDate(filters.value.date_to || null)}`, remove: () => apply({ date_from: '', date_to: '' }) }]
		: []),
]);

const columns = computed<TableColumn[]>(() => [
	{ key: 'action', label: __('What happened') },
	{ key: 'user', label: __('Who') },
	{ key: 'ip_address', label: __('From'), hideOnMobile: true },
	{ key: 'created_at', label: __('When') },
]);

async function askThenClean(): Promise<void> {
	const confirmed = await confirm({
		title: __('Remove old entries?'),
		message: __('Entries older than the period the plugin keeps are deleted. There is no undo.'),
		confirmLabel: __('Remove them'),
		danger: true,
	});

	if (confirmed) {
		cleanup.mutate();
	}
}
</script>

<template>
	<PageHeader :title="__('Activity log')" :description="sprintf(__('%s entries'), String(total))">
		<template #actions>
			<Button variant="outline" icon="trash" class="fd:max-sm:h-11" :loading="cleanup.isLoading.value" @click="askThenClean">{{ __('Remove old entries') }}</Button>
		</template>
	</PageHeader>

	<div class="fd:mt-6 fd:grid fd:gap-4 fd:sm:grid-cols-3">
		<StatTile icon="history" :label="__('Entries')" :value="stats.data.value?.total ?? 0" />
		<StatTile icon="bolt" :label="__('Kinds of action')" :value="stats.data.value?.actions.length ?? 0" />
		<StatTile icon="group" :label="__('People')" :value="stats.data.value?.top_users.length ?? 0" />
	</div>

	<Card flush class="fd:mt-6">
		<div class="fd:flex fd:flex-col fd:gap-3 fd:p-4">
			<div class="fd:flex fd:flex-col fd:gap-3 fd:sm:flex-row fd:sm:items-center">
				<SearchBox :model-value="filters.search" :label="__('Search the log')" class="fd:w-full fd:sm:max-w-xs" @update:model-value="(search: string) => apply({ search })" />
				<Select :model-value="filters.order" :options="sortOptions" :aria-label="__('Order')" class="fd:w-full fd:sm:w-44" @update:model-value="(order: string) => apply({ order })" />
				<Button
					variant="outline"
					icon="filter"
					class="fd:h-11 fd:sm:hidden"
					:aria-expanded="filtersOpen"
					aria-controls="fd-activity-filters"
					@click="filtersOpen = !filtersOpen"
				>
					{{ chips.length ? sprintf(__('Filters (%d)'), chips.length) : __('Filters') }}
				</Button>
			</div>

			<!-- On a phone the filters fold away: five stacked fields would push the log off the screen. -->
			<div id="fd-activity-filters" :class="['fd:grid fd:gap-3 fd:sm:grid-cols-2 fd:lg:grid-cols-5', filtersOpen ? '' : 'fd:max-sm:hidden']">
				<FormField :label="__('Action')">
					<Select :model-value="filters.action" :options="actionOptions" @update:model-value="(action: string) => apply({ action })" />
				</FormField>
				<FormField :label="__('Type')">
					<Select :model-value="filters.object_type" :options="typeOptions" @update:model-value="(object_type: string) => apply({ object_type })" />
				</FormField>
				<FormField :label="__('Person')">
					<Select :model-value="filters.user_id" :options="personOptions" @update:model-value="(user_id: string) => apply({ user_id })" />
				</FormField>
				<FormField :label="__('Period')" class="fd:sm:col-span-2">
					<DateRangePicker :model-value="{ from: filters.date_from, to: filters.date_to }" :max="today" clearable align="end" @change="(range) => apply({ date_from: range.from, date_to: range.to })" />
				</FormField>
			</div>

			<FilterChips :chips="chips" @clear="apply({ action: 'all', object_type: 'all', user_id: '', date_from: '', date_to: '' })" />
		</div>

		<div class="fd:@container fd:border-t fd:border-ui-border">
			<Table :columns="columns" :rows="rows" row-key="id" :loading="activities.isPending.value" :error="activities.error.value" :caption="__('Activity log')">
				<template #cell-action="{ row }">
					<RouterLink :to="`/entry/${row.id}`" class="fd:flex fd:min-h-11 fd:min-w-0 fd:items-start fd:gap-3 fd:rounded-lg fd:text-left fd:focus-visible:outline-2 fd:focus-visible:outline-ui-primary">
						<Icon :icon="lookOf(row.action).icon" :class="['fd:mt-0.5 fd:shrink-0', lookOf(row.action).tone]" />
						<span class="fd:min-w-0">
							<span class="fd:block fd:truncate fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ htmlToText(subjectOf(row)) }}</span>
							<span class="fd:block fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ row.action }} · {{ row.object_type }}</span>
						</span>
					</RouterLink>
				</template>
				<template #cell-user="{ row }">
					<span v-if="row.user_id" class="fd:inline-flex fd:items-center fd:gap-2">
						<Avatar :src="row.user?.avatar" :name="htmlToText(userName(row.user))" :size="28" />
						<span class="fd:truncate fd:text-theme-sm">{{ htmlToText(userName(row.user)) || `#${row.user_id}` }}</span>
					</span>
					<span v-else class="fd:text-theme-sm fd:text-ui-muted">{{ __('The site itself') }}</span>
				</template>
				<template #cell-ip_address="{ row }">
					<span class="fd:text-theme-sm fd:text-ui-muted">{{ row.ip_address || '—' }}</span>
				</template>
				<template #cell-created_at="{ row }">
					<span class="fd:whitespace-nowrap fd:text-theme-sm">{{ formatDateTime(row.created_at) }}</span>
				</template>
				<template #empty>
					<EmptyState icon="history" :title="__('Nothing logged yet')" :description="__('What happens on the site shows up here.')" />
				</template>
			</Table>
		</div>

		<template v-if="(activities.data.value?.totalPages ?? 1) > 1" #footer>
			<Pagination :model-value="filters.page" :total-pages="activities.data.value?.totalPages ?? 1" @update:model-value="(page: number) => setFilters({ page })" />
		</template>
	</Card>
</template>
