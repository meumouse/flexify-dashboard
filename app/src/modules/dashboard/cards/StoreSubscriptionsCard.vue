<script setup lang="ts">
import { useQuery } from '@pinia/colada';
import { computed } from 'vue';
import { PANEL_NAMESPACE, useNamespace } from '@/core/api';
import { __, _n, sprintf } from '@/core/i18n';
import { monthlyRecurring, subscriberCount, type RecurringGroup, type SubscriptionsSummaryReport, type UpcomingRenewals } from '@/shared/woo/subscriptions';
import CardState from './CardState.vue';
import StatRow, { type Stat } from './StatRow.vue';
import { money } from './shared';

/**
 * WooCommerce Subscriptions at a glance: the monthly recurring revenue and the active subscriptions,
 * the renewals due in the next 7 days, and this month's sign-ups and cancellations.
 */

const panel = useNamespace(PANEL_NAMESPACE);
const now = new Date();
const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
const today = now.toISOString().slice(0, 10);

const recurring = useQuery<RecurringGroup[]>({ key: ['woo', 'subscriptions', 'report', 'recurring'], query: () => panel.request('GET', 'woocommerce/subscriptions/reports/recurring') });
const upcoming = useQuery<UpcomingRenewals[]>({ key: ['woo', 'subscriptions', 'report', 'upcoming', 7], query: () => panel.request('GET', 'woocommerce/subscriptions/reports/upcoming?days=7') });
const month = useQuery<SubscriptionsSummaryReport>({
	key: ['woo', 'subscriptions', 'report', 'summary', monthStart, today],
	query: () => panel.request('GET', `woocommerce/subscriptions/reports/summary?from=${monthStart}&to=${today}`),
});

const loading = computed(() => recurring.isPending.value || upcoming.isPending.value || month.isPending.value);
const failed = computed(() => Boolean(recurring.error.value || month.error.value));
const currency = computed(() => month.data.value?.currency || 'BRL');

const stats = computed<Stat[]>(() => {
	const groups = recurring.data.value ?? [];
	const due = upcoming.data.value ?? [];
	const dueCount = due.reduce((sum, day) => sum + day.renewals, 0);

	return [
		{ label: __('Monthly recurring revenue'), value: money(monthlyRecurring(groups), currency.value), icon: 'refresh-cw' },
		{ label: __('Active subscriptions'), value: subscriberCount(groups).active.toLocaleString(), icon: 'user' },
		{
			label: sprintf(_n('%d renewal in 7 days', '%d renewals in 7 days', dueCount), dueCount),
			value: money(
				due.reduce((sum, day) => sum + day.total, 0),
				currency.value,
			),
			icon: 'calendar',
		},
		{
			label: __('Sign-ups / cancellations this month'),
			value: `${(month.data.value?.signup_count ?? 0).toLocaleString()} / ${(month.data.value?.cancel_count ?? 0).toLocaleString()}`,
			icon: 'bar-chart',
		},
	];
});
</script>

<template>
	<CardState v-if="loading" state="loading" :rows="2" />
	<CardState v-else-if="failed" state="error" />
	<StatRow v-else :stats="stats" class="!fd:mb-0" />
</template>
