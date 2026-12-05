<script setup lang="ts">
import { useQuery } from '@pinia/colada';
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import Card from '@/ui/Card.vue';
import Skeleton from '@/ui/Skeleton.vue';
import StoreInboxCard from '@/modules/dashboard/cards/StoreInboxCard.vue';
import StoreSetupCard from '@/modules/dashboard/cards/StoreSetupCard.vue';
import { presetRange, rangeParams } from '@/shared/woo/reportPeriods';
import { useWooApi, withQuery } from '../api';
import { useWooStore } from '../store';

/**
 * The store's home: what needs attention now (orders to fulfil, reviews to moderate, stock running
 * out), how today is going, the setup tasks left and WooCommerce's inbox.
 */

interface Counts {
	orders_to_fulfill_count: number;
	reviews_to_moderate_count: number;
	products_low_in_stock_count: number;
}

interface Indicator {
	stat: string;
	label: string;
	format: string;
	value: number | null;
}

const woo = useWooStore();
const { analytics } = useWooApi();

const counts = useQuery<Counts>({ key: ['woo', 'home', 'counts'], query: () => analytics.request('GET', 'activity-panel/counts') });
const today = useQuery<Indicator[]>({
	key: ['woo', 'home', 'today'],
	query: () => analytics.request('GET', withQuery('reports/performance-indicators', { stats: 'revenue/total_sales,orders/orders_count,orders/avg_order_value', ...rangeParams(presetRange('today')) })),
});

const attention = computed(() => [
	{ label: __('Orders to fulfil'), value: counts.data.value?.orders_to_fulfill_count, href: `${woo.data.urls.orders ?? ''}#/?status=processing` },
	{ label: __('Reviews to moderate'), value: counts.data.value?.reviews_to_moderate_count, href: `${woo.data.urls.product_reviews ?? ''}#/?status=hold` },
	{ label: __('Products low in stock'), value: counts.data.value?.products_low_in_stock_count, href: `${woo.data.urls.products ?? ''}#/stock` },
]);

const show = (item: Indicator) => (item.format === 'currency' ? woo.price(Number(item.value ?? 0)) : Number(item.value ?? 0).toLocaleString());
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6">
		<ul class="fd:grid fd:grid-cols-1 fd:gap-3 fd:@xl:grid-cols-3" :aria-label="__('Needs attention')">
			<li v-for="item in attention" :key="item.label">
				<a :href="item.href" class="fd:flex fd:h-full fd:flex-col fd:gap-1 fd:rounded-2xl fd:border fd:border-(--fd-ui-card-border) fd:bg-(--fd-ui-card-bg) fd:p-4 fd:hover:border-ui-primary">
					<span class="fd:text-theme-sm fd:text-ui-muted">{{ item.label }}</span>
					<Skeleton v-if="counts.isPending.value" width="3rem" />
					<span v-else class="fd:text-title-xs fd:font-semibold fd:tabular-nums fd:text-ui-text">{{ Number(item.value ?? 0).toLocaleString() }}</span>
				</a>
			</li>
		</ul>

		<div class="fd:grid fd:gap-6 fd:@5xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
			<div class="fd:flex fd:flex-col fd:gap-6">
				<Card :title="__('Today')">
					<Skeleton v-if="today.isPending.value" height="4rem" />
					<dl v-else class="fd:grid fd:grid-cols-1 fd:gap-4 fd:@xl:grid-cols-3">
						<div v-for="item in today.data.value ?? []" :key="item.stat">
							<dt class="fd:text-theme-xs fd:text-ui-muted">{{ item.label }}</dt>
							<dd class="fd:text-theme-lg fd:font-semibold fd:tabular-nums fd:text-ui-text">{{ show(item) }}</dd>
						</div>
					</dl>
				</Card>
				<Card :title="__('Store inbox')"><StoreInboxCard /></Card>
			</div>
			<Card :title="__('Store setup')"><StoreSetupCard /></Card>
		</div>
	</div>
</template>
