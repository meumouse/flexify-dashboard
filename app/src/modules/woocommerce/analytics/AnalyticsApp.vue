<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { __ } from '@/core/i18n';
import PageShell from '@/shell/PageShell.vue';
import Button from '@/ui/Button.vue';
import NavMenu, { type NavMenuItem } from '@/ui/NavMenu.vue';
import PageHeader from '@/ui/PageHeader.vue';
import { reportDefinitions } from '@/shared/woo/reports';
import { useWooStore } from '../store';
import { analyticsBoot } from './boot';
import PeriodControls from './PeriodControls.vue';

/** WooCommerce Analytics: the overview, a report or the settings, under the period controls. */

const woo = useWooStore();
const route = useRoute();
const boot = analyticsBoot();
const reports = reportDefinitions(__);

/** A route with the period of the address, so moving between reports keeps it. */
const withPeriod = (path: string) => {
	const query = new URLSearchParams(Object.entries(route.query).filter((entry): entry is [string, string] => typeof entry[1] === 'string')).toString();

	return query ? `${path}?${query}` : path;
};

const items = computed<NavMenuItem[]>(() => [
	{ id: 'overview', label: __('Overview'), to: withPeriod('/') },
	...reports.map((report) => ({ id: report.key, label: report.label, to: withPeriod(`/report/${report.key}`) })),
	{ id: 'stock', label: __('Stock'), href: boot.stock_url },
	{ id: 'customers', label: __('Customers'), href: boot.customers_url },
	...(woo.data.subscriptions ? [{ id: 'subscriptions', label: __('Subscriptions'), to: withPeriod('/subscriptions') }] : []),
	{ id: 'settings', label: __('Settings'), to: '/settings' },
]);

const active = computed(() => (route.path === '/' ? 'overview' : ['/settings', '/subscriptions'].includes(route.path) ? route.path.slice(1) : String(route.params.report ?? '')));
const title = computed(() => items.value.find((item) => item.id === active.value)?.label ?? __('Analytics'));
</script>

<template>
	<PageShell width="full">
		<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
			<PageHeader :title="title" :description="__('Analytics')">
				<template #actions>
					<Button variant="outline" icon="arrow-up-right" :href="woo.data.urls.classic_analytics">{{ __('Classic screen') }}</Button>
				</template>
			</PageHeader>

			<div class="fd:relative fd:overflow-x-auto">
				<NavMenu :items="items" :active-id="active" orientation="horizontal" variant="pills" :label="__('Reports')" />
			</div>

			<PeriodControls v-if="active !== 'settings'" />

			<RouterView />
		</div>
	</PageShell>
</template>
