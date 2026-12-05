<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { errorMessage, isNotFound } from '@/core/errors';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Skeleton from '@/ui/Skeleton.vue';
import type { Address } from '@/shared/woo/types';
import { useCountries, useOrder } from '../queries';
import { useGoBack } from '../shared/routeFilters';
import { useWooStore } from '../store';
import { customerName, formatAddress, formatDate, itemsSubtotal, orderTitle, totalRefunded } from './orderFormat';
import { useOrderHelpers } from './useOrderHelpers';

/**
 * One order on a sheet of paper: who sold, who bought, what, and for how much.
 *
 * Printing the details screen printed the menu, the toolbar and every button with it. This page draws
 * only the sheet, and the print rules hide everything around it.
 */

const woo = useWooStore();
const route = useRoute();
const goBack = useGoBack();
const { price, statusLabel, statusTone } = useOrderHelpers();
const id = computed(() => Number(route.params.id) || 0);
const orderQuery = useOrder(id);
const countriesQuery = useCountries();
const order = computed(() => orderQuery.data.value ?? null);

// Paper is white: the dark scheme is taken off for the print and put back after it.
let wasDark = false;
const beforePrint = () => {
	wasDark = document.documentElement.classList.contains('dark');
	document.documentElement.classList.remove('dark');
};
const afterPrint = () => {
	if (wasDark) {
		document.documentElement.classList.add('dark');
	}
};

onMounted(() => {
	window.addEventListener('beforeprint', beforePrint);
	window.addEventListener('afterprint', afterPrint);
});
onBeforeUnmount(() => {
	window.removeEventListener('beforeprint', beforePrint);
	window.removeEventListener('afterprint', afterPrint);
});

const countryName = (code?: string): string => (countriesQuery.data.value ?? []).find((country) => country.code === code)?.name ?? code ?? '';

/** The address under the name: the name is already the heading of the block. */
const address = (value?: Address | null): string[] => formatAddress(value ? { ...value, first_name: '', last_name: '', country: countryName(value.country) } : value);

const totals = computed(() => {
	const value = order.value;

	if (!value) {
		return [];
	}

	const refunded = totalRefunded(value);

	return [
		{ label: __('Items subtotal'), value: price(itemsSubtotal(value), value) },
		...(Number(value.discount_total) ? [{ label: __('Coupons'), value: `-${price(value.discount_total, value)}` }] : []),
		...(Number(value.shipping_total) ? [{ label: __('Shipping'), value: price(value.shipping_total, value) }] : []),
		...(value.fee_lines ?? []).map((fee) => ({ label: htmlToText(fee.name), value: price(fee.total, value) })),
		...(Number(value.total_tax) ? [{ label: __('Taxes'), value: price(value.total_tax, value) }] : []),
		{ label: __('Order total'), value: price(value.total, value), strong: true },
		...(refunded ? [{ label: __('Refunded'), value: `-${price(refunded, value)}` }] : []),
	];
});

const print = () => window.print();
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6">
		<!-- Visibility rather than display: the sheet sits deep inside the shell, and hiding its ancestors with display would hide it too. -->
		<component :is="'style'">
			@media print { body * { visibility: hidden !important; } .fd-print-sheet, .fd-print-sheet * { visibility: visible !important; } .fd-print-sheet { position: absolute; inset: 0 auto auto 0;
			width: 100%; border: 0 !important; box-shadow: none !important; } .fd-print-sheet tr { break-inside: avoid; } @page { margin: 14mm; } }
		</component>

		<Skeleton v-if="orderQuery.isPending.value" height="40rem" rounded="card" />

		<Notice v-else-if="!order && orderQuery.error.value && !isNotFound(orderQuery.error.value)" tone="error" :title="__('The order could not be loaded.')">
			{{ errorMessage(orderQuery.error.value) }}
			<Button variant="outline" size="sm" icon="refresh-cw" class="fd:mt-3" @click="orderQuery.refetch()">{{ __('Try again') }}</Button>
		</Notice>

		<Card v-else-if="!order">
			<EmptyState icon="search" :title="__('Order not found')" :description="__('The order may have been deleted or you do not have permission to view it.')" />
		</Card>

		<template v-else>
			<PageHeader :title="sprintf(__('Print order #%s'), order.number)" back @back="goBack(`/order/${order.id}`)">
				<template #actions>
					<Button variant="outline" icon="arrow-left" :to="`/order/${order.id}`">{{ __('Back to order') }}</Button>
					<Button icon="printer" @click="print">{{ __('Print') }}</Button>
				</template>
			</PageHeader>

			<Card flush tag="article" class="fd-print-sheet fd:mx-auto fd:w-full fd:max-w-3xl">
				<div class="fd:flex fd:flex-wrap fd:items-start fd:justify-between fd:gap-4 fd:border-b fd:border-ui-border fd:px-6 fd:py-6">
					<div>
						<h2 class="fd:text-theme-xl fd:font-semibold fd:text-ui-text">{{ orderTitle(order) }}</h2>
						<p class="fd:mt-1 fd:text-theme-sm fd:text-ui-muted">{{ formatDate(order.date_created, true) }}</p>
					</div>
					<Badge :tone="statusTone(order.status)">{{ statusLabel(order.status) }}</Badge>
				</div>

				<div class="fd:grid fd:gap-6 fd:border-b fd:border-ui-border fd:px-6 fd:py-6 fd:sm:grid-cols-2">
					<div>
						<h3 class="fd:mb-2 fd:text-theme-xs fd:font-medium fd:uppercase fd:tracking-wide fd:text-ui-muted">{{ __('From') }}</h3>
						<p class="fd:font-semibold fd:text-ui-text">{{ woo.data.store?.name ?? '' }}</p>
						<address class="fd:mt-1 fd:flex fd:flex-col fd:gap-0.5 fd:text-theme-sm fd:not-italic fd:text-ui-muted">
							<span v-for="line in woo.data.store?.address ?? []" :key="line">{{ line }}</span>
							<span v-if="woo.data.store?.email">{{ woo.data.store.email }}</span>
						</address>
					</div>
					<div class="fd:sm:text-right">
						<h3 class="fd:mb-2 fd:text-theme-xs fd:font-medium fd:uppercase fd:tracking-wide fd:text-ui-muted">{{ __('To') }}</h3>
						<p class="fd:font-semibold fd:text-ui-text">{{ customerName(order) }}</p>
						<address class="fd:mt-1 fd:flex fd:flex-col fd:gap-0.5 fd:text-theme-sm fd:not-italic fd:text-ui-muted">
							<span v-for="line in address(order.billing)" :key="line">{{ line }}</span>
							<span v-if="order.billing?.email">{{ order.billing.email }}</span>
							<span v-if="order.billing?.phone">{{ order.billing.phone }}</span>
						</address>
					</div>
				</div>

				<div class="fd:px-6 fd:py-6">
					<ul class="fd:divide-y fd:divide-ui-border" :aria-label="__('Items')">
						<li v-for="item in order.line_items" :key="item.id" class="fd:flex fd:items-start fd:justify-between fd:gap-4 fd:py-3 fd:text-theme-sm">
							<span class="fd:min-w-0 fd:text-ui-text">
								{{ htmlToText(item.name) }}
								<span v-if="item.sku" class="fd:block fd:text-theme-xs fd:text-ui-muted">{{ sprintf(__('SKU: %s'), item.sku) }}</span>
								<span class="fd:block fd:text-theme-xs fd:text-ui-muted">{{ item.quantity }} × {{ price(item.price, order) }}</span>
							</span>
							<span class="fd:whitespace-nowrap fd:font-medium fd:text-ui-text">{{ price(item.total, order) }}</span>
						</li>
					</ul>
					<dl class="fd:ms-auto fd:mt-6 fd:flex fd:w-full fd:flex-col fd:gap-2 fd:text-theme-sm fd:sm:max-w-xs">
						<div
							v-for="row in totals"
							:key="row.label"
							:class="row.strong ? 'fd:flex fd:justify-between fd:gap-4 fd:border-t fd:border-ui-border fd:pt-2 fd:text-theme-md fd:font-semibold fd:text-ui-text' : 'fd:flex fd:justify-between fd:gap-4 fd:text-ui-muted'"
						>
							<dt>{{ row.label }}</dt>
							<dd :class="row.strong ? '' : 'fd:text-ui-text'">{{ row.value }}</dd>
						</div>
					</dl>
				</div>

				<div class="fd:grid fd:gap-4 fd:border-t fd:border-ui-border fd:px-6 fd:py-5 fd:text-theme-sm fd:sm:grid-cols-2">
					<div>
						<p class="fd:text-theme-xs fd:text-ui-muted">{{ __('Payment method') }}</p>
						<p class="fd:text-ui-text">{{ order.payment_method_title || '—' }}</p>
					</div>
					<div v-if="order.shipping_lines?.length" class="fd:sm:text-right">
						<p class="fd:text-theme-xs fd:text-ui-muted">{{ __('Shipping method') }}</p>
						<p class="fd:text-ui-text">{{ order.shipping_lines.map((line) => htmlToText(line.method_title)).join(', ') }}</p>
					</div>
					<div v-if="order.customer_note" class="fd:sm:col-span-2">
						<p class="fd:text-theme-xs fd:text-ui-muted">{{ __('Customer note') }}</p>
						<p class="fd:whitespace-pre-line fd:text-ui-text">{{ order.customer_note }}</p>
					</div>
				</div>
			</Card>
		</template>
	</div>
</template>
