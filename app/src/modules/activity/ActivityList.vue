<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import { useConfirm } from '@/composables/useConfirm';
import FilterChips from '@/modules/users/FilterChips.vue';
import SearchBox from '@/modules/users/SearchBox.vue';
import { useRouteFilters } from '@/modules/users/useRouteFilters';
import { formatDate, formatDateTime } from '@/modules/users/users';
import Avatar from '@/ui/Avatar.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import Icon from '@/ui/icons/Icon.vue';
import Input from '@/ui/Input.vue';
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
			<Button variant="outline" icon="trash" class="max-sm:h-11" :loading="cleanup.isLoading.value" @click="askThenClean">{{ __('Remove old entries') }}</Button>
		</template>
	</PageHeader>

	<div class="mt-6 grid gap-4 sm:grid-cols-3">
		<StatTile icon="history" :label="__('Entries')" :value="stats.data.value?.total ?? 0" />
		<StatTile icon="bolt" :label="__('Kinds of action')" :value="stats.data.value?.actions.length ?? 0" />
		<StatTile icon="group" :label="__('People')" :value="stats.data.value?.top_users.length ?? 0" />
	</div>

	<Card flush class="mt-6">
		<div class="flex flex-col gap-3 p-4">
			<div class="flex flex-col gap-3 sm:flex-row sm:items-center">
				<SearchBox :model-value="filters.search" :label="__('Search the log')" class="w-full sm:max-w-xs" @update:model-value="(search: string) => apply({ search })" />
				<Select :model-value="filters.order" :options="sortOptions" :aria-label="__('Order')" class="w-full sm:w-44" @update:model-value="(order: string) => apply({ order })" />
				<Button
					variant="outline"
					icon="filter"
					class="h-11 sm:hidden"
					:aria-expanded="filtersOpen"
					aria-controls="fd-activity-filters"
					@click="filtersOpen = !filtersOpen"
				>
					{{ chips.length ? sprintf(__('Filters (%d)'), chips.length) : __('Filters') }}
				</Button>
			</div>

			<!-- On a phone the filters fold away: five stacked fields would push the log off the screen. -->
			<div id="fd-activity-filters" :class="['grid gap-3 sm:grid-cols-2 lg:grid-cols-5', filtersOpen ? '' : 'max-sm:hidden']">
				<FormField :label="__('Action')">
					<Select :model-value="filters.action" :options="actionOptions" @update:model-value="(action: string) => apply({ action })" />
				</FormField>
				<FormField :label="__('Type')">
					<Select :model-value="filters.object_type" :options="typeOptions" @update:model-value="(object_type: string) => apply({ object_type })" />
				</FormField>
				<FormField :label="__('Person')">
					<Select :model-value="filters.user_id" :options="personOptions" @update:model-value="(user_id: string) => apply({ user_id })" />
				</FormField>
				<FormField :label="__('From')">
					<Input :model-value="filters.date_from" type="date" :max="filters.date_to || today" @update:model-value="(value: string | number) => apply({ date_from: String(value) })" />
				</FormField>
				<FormField :label="__('To')">
					<Input :model-value="filters.date_to" type="date" :min="filters.date_from || undefined" :max="today" @update:model-value="(value: string | number) => apply({ date_to: String(value) })" />
				</FormField>
			</div>

			<FilterChips :chips="chips" @clear="apply({ action: 'all', object_type: 'all', user_id: '', date_from: '', date_to: '' })" />
		</div>

		<div class="@container border-t border-ui-border">
			<Table :columns="columns" :rows="rows" row-key="id" :loading="activities.isPending.value" :error="activities.error.value" :caption="__('Activity log')">
				<template #cell-action="{ row }">
					<RouterLink :to="`/entry/${row.id}`" class="flex min-h-11 min-w-0 items-start gap-3 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-ui-primary">
						<Icon :icon="lookOf(row.action).icon" :class="['mt-0.5 shrink-0', lookOf(row.action).tone]" />
						<span class="min-w-0">
							<span class="block truncate text-theme-sm font-medium text-ui-text">{{ htmlToText(subjectOf(row)) }}</span>
							<span class="block truncate text-theme-xs text-ui-muted">{{ row.action }} · {{ row.object_type }}</span>
						</span>
					</RouterLink>
				</template>
				<template #cell-user="{ row }">
					<span v-if="row.user_id" class="inline-flex items-center gap-2">
						<Avatar :src="row.user?.avatar" :name="htmlToText(userName(row.user))" :size="28" />
						<span class="truncate text-theme-sm">{{ htmlToText(userName(row.user)) || `#${row.user_id}` }}</span>
					</span>
					<span v-else class="text-theme-sm text-ui-muted">{{ __('The site itself') }}</span>
				</template>
				<template #cell-ip_address="{ row }">
					<span class="text-theme-sm text-ui-muted">{{ row.ip_address || '—' }}</span>
				</template>
				<template #cell-created_at="{ row }">
					<span class="whitespace-nowrap text-theme-sm">{{ formatDateTime(row.created_at) }}</span>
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
