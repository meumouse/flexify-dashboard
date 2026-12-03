<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import Badge from '@/ui/Badge.vue';
import Card from '@/ui/Card.vue';
import Link from '@/ui/Link.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { subscriptionStatusTone } from '@/shared/woo/subscriptions';
import { formatDate } from '../orders/orderFormat';
import { useWooStore } from '../store';
import { useSubscriptions } from './queries';

/**
 * The subscriptions of an order (those it started or renewed) or of a customer, for the order and
 * customer screens. Each one opens in the subscriptions screen.
 */
const props = defineProps<{
	/** Subscriptions this order started, renewed, switched or resubscribed. */
	orderId?: number;
	/** Subscriptions of this customer. */
	customerId?: number;
}>();

const woo = useWooStore();
const list = useSubscriptions(() => ({ order_id: props.orderId ?? '', customer: props.customerId ?? '', per_page: 10, orderby: 'date', order: 'desc' }));
const rows = computed(() => list.data.value?.items ?? []);
const statusLabels = new Map((woo.data.subscriptions?.statuses ?? []).map((status) => [status.value, status.label]));
const base = woo.data.urls.subscriptions ?? '';
const allUrl = computed(() => (props.customerId ? `${base}#/?customer=${props.customerId}` : base));
</script>

<template>
	<Card v-if="list.isPending.value || rows.length" :title="__('Subscriptions')">
		<template v-if="customerId && rows.length" #actions>
			<Link :href="allUrl">{{ __('All subscriptions') }}</Link>
		</template>
		<Skeleton v-if="list.isPending.value" height="4rem" />
		<ul v-else class="divide-y divide-ui-border text-theme-sm" :aria-label="__('Subscriptions')">
			<li v-for="row in rows" :key="row.id" class="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
				<Link :href="`${base}#/subscription/${row.id}`" class="font-medium">{{ `#${row.number}` }}</Link>
				<Badge :tone="subscriptionStatusTone(row.status)">{{ statusLabels.get(row.status) ?? row.status }}</Badge>
				<span class="text-ui-muted">{{ row.recurring }}</span>
				<span v-if="row.dates.next_payment" class="ms-auto text-ui-muted">{{ formatDate(row.dates.next_payment) }}</span>
			</li>
		</ul>
	</Card>
</template>
