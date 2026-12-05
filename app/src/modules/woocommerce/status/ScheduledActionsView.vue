<script setup lang="ts">
import { useQuery, useQueryCache } from '@pinia/colada';
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { PANEL_NAMESPACE, useNamespace } from '@/core/api';
import type { Page } from '@/core/api/client';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Notice from '@/ui/Notice.vue';
import Pagination from '@/ui/Pagination.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import Tabs from '@/ui/Tabs.vue';
import SearchField from '../components/SearchField.vue';
import { useWooApi, withQuery } from '../api';
import { formatDate } from '../orders/orderFormat';

/**
 * Action Scheduler's queue — the background work of WooCommerce and its extensions — by status, with
 * a pending action run now or canceled, and the last log lines of each.
 */

interface ScheduledAction {
	id: number;
	hook: string;
	group: string;
	args: unknown;
	status: string;
	date: string | null;
	log: string[];
}

const { fd } = useWooApi();
const panel = useNamespace(PANEL_NAMESPACE);
const cache = useQueryCache();
const toasts = useToasts();
const KEY = ['woo', 'scheduled-actions'];

const status = ref('pending');
// A link may name what to look for (`#/scheduled-actions?search=123`), as a subscription's does.
const route = useRoute();
const search = ref(typeof route.query.search === 'string' ? route.query.search : '');
const page = ref(1);

const actions = useQuery<Page<ScheduledAction>>({
	key: () => [...KEY, status.value, search.value, page.value],
	query: () => panel.requestPage<ScheduledAction>(withQuery('woocommerce/scheduled-actions', { status: status.value, search: search.value || undefined, page: page.value, per_page: 20 })),
	placeholderData: (previous) => previous,
});
const counts = useQuery<Record<string, number>>({ key: [...KEY, 'counts'], query: () => fd('GET', 'scheduled-actions/counts') });

const tabs = computed(() =>
	[
		{ value: 'pending', label: __('Pending') },
		{ value: 'past-due', label: __('Past due') },
		{ value: 'in-progress', label: __('In progress') },
		{ value: 'failed', label: __('Failed') },
		{ value: 'complete', label: __('Complete') },
		{ value: 'canceled', label: __('Canceled') },
	].map((tab) => ({ ...tab, badge: counts.data.value?.[tab.value] })),
);
const tab = computed({ get: () => status.value, set: (value: string) => ((status.value = value), (page.value = 1)) });

const columns = computed<TableColumn[]>(() => [
	{ key: 'hook', label: __('Hook') },
	{ key: 'status', label: __('Status'), hideOnMobile: true },
	{ key: 'date', label: __('Scheduled for') },
	{ key: 'actions', label: __('Actions'), srOnly: true, align: 'right' },
]);

const busy = ref<number | null>(null);

async function act(action: ScheduledAction, operation: 'run' | 'cancel'): Promise<void> {
	busy.value = action.id;

	try {
		await fd('POST', `scheduled-actions/${action.id}/${operation}`);
		refreshQueries(cache, KEY);
		toasts.success(operation === 'run' ? sprintf(__('%s ran'), action.hook) : sprintf(__('%s was canceled'), action.hook));
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		busy.value = null;
	}
}

const tone = (value: string) => (value === 'failed' ? 'danger' : value === 'complete' ? 'success' : value === 'pending' ? 'warning' : 'neutral');
</script>

<template>
	<Notice v-if="actions.error.value" tone="error">{{ errorMessage(actions.error.value) }}</Notice>
	<Card v-else flush>
		<div class="fd:flex fd:flex-col fd:gap-3 fd:p-4">
			<Tabs v-model="tab" :tabs="tabs" :label="__('Action status')" />
			<div class="fd:w-full fd:sm:max-w-sm">
				<SearchField :model-value="search" :label="__('Search actions')" @update:model-value="(search = $event), (page = 1)" />
			</div>
		</div>
		<div class="fd:border-t fd:border-ui-border">
			<Table :columns="columns" :rows="actions.data.value?.items ?? []" row-key="id" :loading="actions.isPending.value" :caption="__('Scheduled actions')">
				<template #cell-hook="{ row }">
					<p class="fd:break-all fd:font-mono fd:text-theme-xs fd:font-medium fd:text-ui-text">{{ row.hook }}</p>
					<p v-if="row.group" class="fd:text-theme-xs fd:text-ui-muted">{{ row.group }}</p>
					<p v-if="row.log.length" class="fd:mt-1 fd:text-theme-xs fd:text-ui-muted">{{ row.log[row.log.length - 1] }}</p>
				</template>
				<template #cell-status="{ row }"><Badge :tone="tone(row.status)">{{ row.status }}</Badge></template>
				<template #cell-date="{ row }">{{ row.date ? formatDate(row.date, true) : '—' }}</template>
				<template #cell-actions="{ row }">
					<div v-if="row.status === 'pending'" class="fd:flex fd:justify-end fd:gap-2">
						<Button size="sm" variant="outline" :loading="busy === row.id" :aria-label="sprintf(__('Run %s now'), row.hook)" @click="act(row, 'run')">{{ __('Run') }}</Button>
						<Button size="sm" variant="ghost" :disabled="busy === row.id" :aria-label="sprintf(__('Cancel %s'), row.hook)" @click="act(row, 'cancel')">{{ __('Cancel') }}</Button>
					</div>
				</template>
				<template #empty><EmptyState icon="clock" :title="__('No actions here')" /></template>
			</Table>
		</div>
		<div v-if="(actions.data.value?.totalPages ?? 1) > 1" class="fd:border-t fd:border-ui-border fd:p-4">
			<Pagination v-model="page" :total-pages="actions.data.value?.totalPages ?? 1" />
		</div>
	</Card>
</template>
