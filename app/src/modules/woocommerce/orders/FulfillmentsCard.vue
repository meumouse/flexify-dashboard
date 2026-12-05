<script setup lang="ts">
import { useQuery } from '@pinia/colada';
import { useNamespace } from '@/core/api';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import Badge from '@/ui/Badge.vue';
import Card from '@/ui/Card.vue';
import Link from '@/ui/Link.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { formatDate } from './orderFormat';

/**
 * The shipments of an order, when WooCommerce's fulfillments (beta) and its REST API v4 are on: each
 * with its status, tracking and items. Creating and editing them stays on WooCommerce's order screen,
 * which owns the flow while the feature is in beta.
 */

interface Fulfillment {
	id: number;
	status: string;
	is_fulfilled: boolean;
	date_fulfilled: string | null;
	meta_data: { key: string; value: unknown }[];
	items?: { item_id: number; qty: number }[];
}

const props = defineProps<{ orderId: number; nativeUrl: string }>();

const v4 = useNamespace('wc/v4');
const fulfillments = useQuery<Fulfillment[]>({
	key: () => ['woo', 'fulfillments', props.orderId],
	query: () => v4.request('GET', `fulfillments?order_id=${props.orderId}`),
});

const meta = (fulfillment: Fulfillment, key: string) => String(fulfillment.meta_data.find((entry) => entry.key === key)?.value ?? '');
</script>

<template>
	<Card :title="__('Fulfillments')">
		<Skeleton v-if="fulfillments.isPending.value" height="4rem" />
		<p v-else-if="fulfillments.error.value" class="fd:text-theme-sm fd:text-ui-danger">{{ errorMessage(fulfillments.error.value) }}</p>
		<p v-else-if="!fulfillments.data.value?.length" class="fd:text-theme-sm fd:text-ui-muted">{{ __('Nothing shipped yet.') }}</p>
		<ul v-else class="fd:flex fd:flex-col fd:gap-3 fd:text-theme-sm" :aria-label="__('Fulfillments')">
			<li v-for="fulfillment in fulfillments.data.value" :key="fulfillment.id" class="fd:flex fd:flex-col fd:gap-1">
				<p class="fd:flex fd:flex-wrap fd:items-center fd:gap-2 fd:font-medium fd:text-ui-text">
					<span>{{ sprintf(__('Shipment #%d'), fulfillment.id) }}</span>
					<Badge :tone="fulfillment.is_fulfilled ? 'success' : 'warning'">{{ fulfillment.is_fulfilled ? __('Fulfilled') : __('Unfulfilled') }}</Badge>
				</p>
				<p v-if="meta(fulfillment, '_tracking_number')" class="fd:text-ui-muted">
					{{ meta(fulfillment, '_shipment_provider') }} {{ meta(fulfillment, '_tracking_number') }}
				</p>
				<p v-if="fulfillment.date_fulfilled" class="fd:text-theme-xs fd:text-ui-muted">{{ formatDate(fulfillment.date_fulfilled) }}</p>
			</li>
		</ul>
		<Link v-if="nativeUrl" :href="nativeUrl" class="fd:mt-3 fd:inline-block fd:text-theme-sm">{{ __('Manage shipments on the classic screen') }}</Link>
	</Card>
</template>
