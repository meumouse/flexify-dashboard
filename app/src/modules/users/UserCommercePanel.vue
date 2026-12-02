<script setup lang="ts">
import { useQuery } from '@pinia/colada';
import { computed } from 'vue';
import { useNamespace } from '@/core/api';
import { __ } from '@/core/i18n';
import { useSessionStore } from '@/stores/session';
import Badge from '@/ui/Badge.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { formatDate } from './users';

/**
 * What a user bought, when they are a customer of the store. Only offered with WooCommerce active
 * (the tab is left out otherwise), so `wc/v3` is there to ask.
 */

interface Customer {
	id: number;
	orders_count?: number;
	total_spent?: string;
	billing?: Record<string, string>;
}

interface Order {
	id: number;
	number: string;
	status: string;
	total: string;
	currency: string;
	date_created: string;
}

const props = defineProps<{ userId: number }>();

const wc = useNamespace('wc/v3');
const session = useSessionStore();

const customer = useQuery({
	key: () => ['woo-customer', props.userId],
	query: ({ signal }) => wc.request<Customer>('GET', `customers/${props.userId}`, undefined, { signal }),
});

const orders = useQuery({
	key: () => ['woo-customer-orders', props.userId],
	enabled: () => Boolean(customer.data.value?.id),
	query: ({ signal }) => wc.request<Order[]>('GET', `orders?customer=${props.userId}&per_page=10`, undefined, { signal }),
});

const billing = computed(() => customer.data.value?.billing ?? {});
const address = computed(() => {
	const b = billing.value;

	return [[b.first_name, b.last_name].filter(Boolean).join(' '), b.address_1, b.address_2, [b.city, b.state, b.postcode].filter(Boolean).join(', '), b.country, b.phone].filter(Boolean);
});

const orderUrl = (order: Order) => `${session.urls.admin}admin.php?page=wc-orders&action=edit&id=${order.id}`;
</script>

<template>
	<Card v-if="customer.isPending.value && !customer.error.value">
		<Skeleton :lines="5" />
	</Card>

	<!-- A user who never bought anything is not a customer, and WooCommerce says so with a 404. -->
	<Card v-else-if="customer.error.value || !customer.data.value">
		<EmptyState icon="cart" :title="__('This user is not a customer of the store.')" />
	</Card>

	<div v-else class="grid gap-6 lg:grid-cols-3">
		<Card :title="__('Customer')" class="lg:col-span-2">
			<dl class="mb-5 grid grid-cols-2 gap-4">
				<div>
					<dt class="text-theme-xs text-ui-muted">{{ __('Orders') }}</dt>
					<dd class="text-title-xs font-bold text-ui-text">{{ customer.data.value.orders_count ?? 0 }}</dd>
				</div>
				<div>
					<dt class="text-theme-xs text-ui-muted">{{ __('Total spent') }}</dt>
					<dd class="text-title-xs font-bold text-ui-text">{{ customer.data.value.total_spent ?? '0' }}</dd>
				</div>
			</dl>

			<h4 class="mb-2 text-theme-sm font-semibold text-ui-text">{{ __('Recent orders') }}</h4>
			<Skeleton v-if="orders.isPending.value" :lines="3" />
			<p v-else-if="!orders.data.value?.length" class="text-theme-sm text-ui-muted">{{ __('No orders yet.') }}</p>
			<ul v-else class="flex flex-col gap-1">
				<li v-for="order in orders.data.value" :key="order.id">
					<a :href="orderUrl(order)" class="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl p-2 text-theme-sm hover:bg-ui-surface-muted focus-visible:outline-2 focus-visible:outline-ui-primary">
						<span class="font-medium text-ui-text">#{{ order.number }}</span>
						<Badge tone="info">{{ order.status }}</Badge>
						<span class="text-ui-muted">{{ formatDate(order.date_created) }}</span>
						<span class="font-medium text-ui-text">{{ order.total }}</span>
					</a>
				</li>
			</ul>
		</Card>

		<Card :title="__('Billing address')">
			<address v-if="address.length" class="text-theme-sm not-italic text-ui-text">
				<template v-for="(line, index) in address" :key="index">{{ line }}<br v-if="index < address.length - 1" /></template>
			</address>
			<p v-else class="text-theme-sm text-ui-muted">{{ __('No billing address on file.') }}</p>
		</Card>
	</div>
</template>
