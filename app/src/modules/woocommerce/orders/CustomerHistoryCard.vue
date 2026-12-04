<script setup lang="ts">
import { __ } from '@/core/i18n';
import type { Order, OrderContext } from '@/shared/woo/types';
import Card from '@/ui/Card.vue';
import { useOrderHelpers } from './useOrderHelpers';

/**
 * WooCommerce's "Customer history" box: the customer's orders, revenue and average order value, with
 * the statuses Analytics leaves out of the count.
 */
defineProps<{ history: NonNullable<OrderContext['customer_history']>; order: Order }>();

const { price } = useOrderHelpers();
</script>

<template>
	<Card :title="__('Customer history')" data-order-card="customer-history">
		<dl class="grid grid-cols-2 gap-3">
			<div class="min-w-0 rounded-xl bg-ui-surface-muted px-3 py-2.5">
				<dt class="text-theme-xs text-ui-muted">{{ __('Total orders') }}</dt>
				<dd class="font-semibold text-ui-text">{{ history.orders_count.toLocaleString() }}</dd>
			</div>
			<div class="min-w-0 rounded-xl bg-ui-surface-muted px-3 py-2.5">
				<dt class="text-theme-xs text-ui-muted">{{ __('Average order value') }}</dt>
				<dd class="truncate font-semibold text-ui-text">{{ price(history.avg_order_value, order) }}</dd>
			</div>
			<div class="col-span-2 min-w-0 rounded-xl bg-ui-surface-muted px-3 py-2.5">
				<dt class="text-theme-xs text-ui-muted">{{ __('Total revenue') }}</dt>
				<dd class="truncate font-semibold text-ui-text">{{ price(history.total_spend, order) }}</dd>
			</div>
		</dl>
		<p v-if="history.description" class="mt-3 text-theme-xs text-ui-muted">{{ history.description }}</p>
	</Card>
</template>
