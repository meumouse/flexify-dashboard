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
		<dl class="fd:grid fd:grid-cols-2 fd:gap-3">
			<div class="fd:min-w-0 fd:rounded-xl fd:bg-ui-surface-muted fd:px-3 fd:py-2.5">
				<dt class="fd:text-theme-xs fd:text-ui-muted">{{ __('Total orders') }}</dt>
				<dd class="fd:font-semibold fd:text-ui-text">{{ history.orders_count.toLocaleString() }}</dd>
			</div>
			<div class="fd:min-w-0 fd:rounded-xl fd:bg-ui-surface-muted fd:px-3 fd:py-2.5">
				<dt class="fd:text-theme-xs fd:text-ui-muted">{{ __('Average order value') }}</dt>
				<dd class="fd:truncate fd:font-semibold fd:text-ui-text">{{ price(history.avg_order_value, order) }}</dd>
			</div>
			<div class="fd:col-span-2 fd:min-w-0 fd:rounded-xl fd:bg-ui-surface-muted fd:px-3 fd:py-2.5">
				<dt class="fd:text-theme-xs fd:text-ui-muted">{{ __('Total revenue') }}</dt>
				<dd class="fd:truncate fd:font-semibold fd:text-ui-text">{{ price(history.total_spend, order) }}</dd>
			</div>
		</dl>
		<p v-if="history.description" class="fd:mt-3 fd:text-theme-xs fd:text-ui-muted">{{ history.description }}</p>
	</Card>
</template>
