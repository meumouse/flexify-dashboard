<script setup lang="ts">
import { useQuery } from '@pinia/colada';
import { computed } from 'vue';
import { errorMessage } from '@/core/errors';
import { __, _n, sprintf } from '@/core/i18n';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';
import Skeleton from '@/ui/Skeleton.vue';
import TrendBadge from '@/ui/TrendBadge.vue';
import { percentChange } from '@/shared/woo/reportPeriods';
import { monthlyRecurring, subscriberCount, type RecurringGroup, type SubscriptionsSummaryReport, type UpcomingRenewals } from '@/shared/woo/subscriptions';
import { useWooApi, withQuery } from '../api';
import { formatDate } from '../orders/orderFormat';
import { useWooStore } from '../store';
import { useReportFormat } from './format';
import { usePeriod } from './usePeriod';

/**
 * WooCommerce Subscriptions in Analytics: sign-ups, renewals and cancellations of the period against
 * the compared one, the recurring revenue the active subscriptions bring each month, the renewals due
 * in the next 30 days and the subscriptions by product. The plugin's own reports are legacy
 * WooCommerce report pages with no route; these read the panel's (`reports/*`).
 */

interface ProductRow {
	product_id: number;
	parent_id: number;
	name: string;
	subscriptions: number;
	recurring_total: number;
	product_total: number;
}

const woo = useWooStore();
const { fd } = useWooApi();
const format = useReportFormat();
const { range, previous } = usePeriod();

const current = useQuery<SubscriptionsSummaryReport>({
	key: () => ['woo', 'subscriptions', 'report', 'summary', range.value.from, range.value.to],
	query: () => fd<SubscriptionsSummaryReport>('GET', withQuery('subscriptions/reports/summary', { from: range.value.from, to: range.value.to })),
});
const compared = useQuery<SubscriptionsSummaryReport>({
	key: () => ['woo', 'subscriptions', 'report', 'summary', previous.value.from, previous.value.to],
	query: () => fd<SubscriptionsSummaryReport>('GET', withQuery('subscriptions/reports/summary', { from: previous.value.from, to: previous.value.to })),
});
const recurring = useQuery<RecurringGroup[]>({ key: ['woo', 'subscriptions', 'report', 'recurring'], query: () => fd<RecurringGroup[]>('GET', 'subscriptions/reports/recurring') });
const upcoming = useQuery<UpcomingRenewals[]>({ key: ['woo', 'subscriptions', 'report', 'upcoming'], query: () => fd<UpcomingRenewals[]>('GET', 'subscriptions/reports/upcoming?days=30') });
const products = useQuery<ProductRow[]>({ key: ['woo', 'subscriptions', 'report', 'products'], query: () => fd<ProductRow[]>('GET', 'subscriptions/reports/products') });

const STATS: { key: keyof SubscriptionsSummaryReport; label: string; money: boolean; inverse?: boolean }[] = [
	{ key: 'signup_count', label: __('Sign-ups'), money: false },
	{ key: 'signup_revenue', label: __('Sign-up revenue'), money: true },
	{ key: 'renewal_count', label: __('Renewals'), money: false },
	{ key: 'renewal_revenue', label: __('Renewal revenue'), money: true },
	{ key: 'cancel_count', label: __('Cancellations'), money: false, inverse: true },
];

const stats = computed(() =>
	STATS.map((stat) => {
		const value = Number(current.data.value?.[stat.key] ?? 0);
		const before = compared.data.value ? Number(compared.data.value[stat.key] ?? 0) : null;

		return { ...stat, value, change: before === null ? null : percentChange(value, before) };
	}),
);

const mrr = computed(() => monthlyRecurring(recurring.data.value ?? []));
const subscribers = computed(() => subscriberCount(recurring.data.value ?? []));
const upcomingTotal = computed(() => (upcoming.data.value ?? []).reduce((sum, day) => sum + day.total, 0));
const upcomingCount = computed(() => (upcoming.data.value ?? []).reduce((sum, day) => sum + day.renewals, 0));
const subscriptionsUrl = woo.data.urls.subscriptions ?? '';
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6">
		<Notice v-if="current.error.value" tone="error">{{ errorMessage(current.error.value) }}</Notice>

		<Card :title="__('Subscriptions in the period')">
			<Skeleton v-if="current.isPending.value" height="6rem" />
			<ul v-else class="fd:grid fd:grid-cols-2 fd:gap-3 fd:@3xl:grid-cols-5" :aria-label="__('Subscriptions in the period')">
				<li v-for="stat in stats" :key="stat.key" class="fd:flex fd:flex-col fd:gap-1 fd:rounded-xl fd:border fd:border-ui-border fd:p-3">
					<span class="fd:text-theme-xs fd:text-ui-muted">{{ stat.label }}</span>
					<span class="fd:text-theme-lg fd:font-semibold fd:tabular-nums fd:text-ui-text">{{ format(stat.value, stat.money ? 'currency' : 'number') }}</span>
					<TrendBadge v-if="!compared.isPending.value" :value="stat.change" :inverse="stat.inverse" />
				</li>
			</ul>
		</Card>

		<div class="fd:grid fd:gap-6 fd:@3xl:grid-cols-2">
			<Card :title="__('Recurring revenue')">
				<Skeleton v-if="recurring.isPending.value" height="6rem" />
				<dl v-else class="fd:grid fd:grid-cols-2 fd:gap-3" :aria-label="__('Recurring revenue')">
					<div class="fd:flex fd:flex-col fd:gap-1 fd:rounded-xl fd:border fd:border-ui-border fd:p-3">
						<dt class="fd:text-theme-xs fd:text-ui-muted">{{ __('Monthly recurring revenue') }}</dt>
						<dd class="fd:text-theme-lg fd:font-semibold fd:tabular-nums fd:text-ui-text">{{ format(mrr, 'currency') }}</dd>
					</div>
					<div class="fd:flex fd:flex-col fd:gap-1 fd:rounded-xl fd:border fd:border-ui-border fd:p-3">
						<dt class="fd:text-theme-xs fd:text-ui-muted">{{ __('Active subscriptions') }}</dt>
						<dd class="fd:text-theme-lg fd:font-semibold fd:tabular-nums fd:text-ui-text">{{ format(subscribers.active, 'number') }}</dd>
						<dd v-if="subscribers.pendingCancel" class="fd:text-theme-xs fd:text-ui-muted">
							{{ sprintf(_n('%d ending at the end of the paid period', '%d ending at the end of the paid period', subscribers.pendingCancel), subscribers.pendingCancel) }}
						</dd>
					</div>
				</dl>
				<p class="fd:mt-3 fd:text-theme-xs fd:text-ui-muted">{{ __('Each active subscription’s recurring total spread over the days of its billing cycle.') }}</p>
			</Card>

			<Card :title="__('Renewals in the next 30 days')">
				<template v-if="upcomingCount" #actions>
					<Link :href="`${subscriptionsUrl}#/?next_payment=30&orderby=next_payment&order=asc`">{{ __('See subscriptions') }}</Link>
				</template>
				<Skeleton v-if="upcoming.isPending.value" height="6rem" />
				<EmptyState v-else-if="!upcomingCount" icon="calendar" :title="__('No renewals due in the next 30 days')" />
				<template v-else>
					<p class="fd:mb-3 fd:text-theme-sm fd:text-ui-muted">
						{{ sprintf(_n('%1$d renewal, %2$s', '%1$d renewals, %2$s', upcomingCount), upcomingCount, format(upcomingTotal, 'currency')) }}
					</p>
					<table class="fd:w-full fd:text-theme-sm">
						<caption class="fd:sr-only">{{ __('Renewals in the next 30 days') }}</caption>
						<thead>
							<tr>
								<th scope="col" class="fd:pb-2 fd:text-left fd:text-theme-xs fd:font-medium fd:text-ui-muted">{{ __('Day') }}</th>
								<th scope="col" class="fd:pb-2 fd:text-right fd:text-theme-xs fd:font-medium fd:text-ui-muted">{{ __('Renewals') }}</th>
								<th scope="col" class="fd:pb-2 fd:text-right fd:text-theme-xs fd:font-medium fd:text-ui-muted">{{ __('Total') }}</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="day in upcoming.data.value" :key="day.day" class="fd:border-t fd:border-ui-border">
								<td class="fd:py-2">{{ formatDate(`${day.day}T12:00:00`) }}</td>
								<td class="fd:py-2 fd:text-right fd:tabular-nums">{{ day.renewals }}</td>
								<td class="fd:py-2 fd:text-right fd:tabular-nums">{{ format(day.total, 'currency') }}</td>
							</tr>
						</tbody>
					</table>
				</template>
			</Card>
		</div>

		<Card :title="__('Subscriptions by product')">
			<Skeleton v-if="products.isPending.value" height="8rem" />
			<EmptyState v-else-if="!products.data.value?.length" icon="package" :title="__('No subscriptions yet')" />
			<table v-else class="fd:w-full fd:text-theme-sm">
				<caption class="fd:sr-only">{{ __('Subscriptions by product') }}</caption>
				<thead>
					<tr>
						<th scope="col" class="fd:pb-2 fd:text-left fd:text-theme-xs fd:font-medium fd:text-ui-muted">{{ __('Product') }}</th>
						<th scope="col" class="fd:pb-2 fd:text-right fd:text-theme-xs fd:font-medium fd:text-ui-muted">{{ __('Subscriptions') }}</th>
						<th scope="col" class="fd:pb-2 fd:text-right fd:text-theme-xs fd:font-medium fd:text-ui-muted">{{ __('Recurring total') }}</th>
					</tr>
				</thead>
				<tbody>
					<tr v-for="row in products.data.value" :key="row.product_id" class="fd:border-t fd:border-ui-border">
						<td class="fd:py-2">
							<Link :href="`${subscriptionsUrl}#/?product=${row.product_id}&product_name=${encodeURIComponent(row.name)}`">{{ row.name }}</Link>
						</td>
						<td class="fd:py-2 fd:text-right fd:tabular-nums">{{ row.subscriptions }}</td>
						<td class="fd:py-2 fd:text-right fd:tabular-nums">{{ format(row.recurring_total, 'currency') }}</td>
					</tr>
				</tbody>
			</table>
		</Card>
	</div>
</template>
