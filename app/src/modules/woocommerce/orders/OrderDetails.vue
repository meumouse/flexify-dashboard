<script setup lang="ts">
import { useQueryCache } from '@pinia/colada';
import { computed, defineAsyncComponent, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { errorMessage, isNotFound } from '@/core/errors';
import { htmlToText } from '@/core/html';
import { __, _n, sprintf } from '@/core/i18n';
import { applyFilters } from '@/shared/hooks.js';
import { useSessionStore } from '@/stores/session';
import Avatar from '@/ui/Avatar.vue';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Icon from '@/ui/icons/Icon.vue';
import IconButton from '@/ui/IconButton.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Skeleton from '@/ui/Skeleton.vue';
import type { Address, ExtensionCard as ExtensionCardData, OrderLineItem } from '@/shared/woo/types';
import Thumb from '../components/Thumb.vue';
import { orderKeys, useCountries, useOrder, useOrderAction, useOrderContext, useOrderSiblings, useOrdersBulk, useUpdateOrder } from '../queries';
import { useGoBack } from '../shared/routeFilters';
import { useWooStore } from '../store';
import AddressModal from './AddressModal.vue';
import ExtensionCard from './ExtensionCard.vue';
import FulfillmentsCard from './FulfillmentsCard.vue';
import OrderNotes from './OrderNotes.vue';
import RefundModal from './RefundModal.vue';
import { customerName, formatDate, hasShippingAddress, itemsCount, itemsSubtotal, orderTitle, totalRefunded } from './orderFormat';
import { useOrderHelpers } from './useOrderHelpers';
import { refreshQueries } from '@/core/queries';

/** Everything about one order: items, totals, refunds, notes, customer, addresses, payment and origin. */

// Only fetched on a store with WooCommerce Subscriptions.
const SubscriptionsCard = defineAsyncComponent(() => import('../subscriptions/SubscriptionsCard.vue'));

const STATUSES_WITHOUT_REFUND = ['pending', 'failed', 'cancelled', 'checkout-draft', 'trash'];
const EDITABLE_ITEM_STATUSES = ['pending', 'on-hold', 'checkout-draft'];

const woo = useWooStore();
const session = useSessionStore();
const route = useRoute();
const router = useRouter();
const goBack = useGoBack();
const confirm = useConfirm();
const toasts = useToasts();
const cache = useQueryCache();
const { price, classicUrl, statusItems, statusLabel, statusTone } = useOrderHelpers();

const id = computed(() => Number(route.params.id) || 0);
const orderQuery = useOrder(id);
const contextQuery = useOrderContext(id);
const countriesQuery = useCountries();
const order = computed(() => orderQuery.data.value ?? null);
const context = computed(() => contextQuery.data.value ?? null);
const siblingsQuery = useOrderSiblings(id, () => order.value?.date_created_gmt);
const siblings = computed(() => siblingsQuery.data.value ?? { previous: null, next: null });
const updateOrder = useUpdateOrder();
const orderAction = useOrderAction(id);
const bulk = useOrdersBulk();

const refundOpen = ref(false);
const addressModal = ref<{ open: boolean; type: 'billing' | 'shipping' }>({ open: false, type: 'billing' });
const extensionCards = ref<ExtensionCardData[]>([]);

/** Pull the order, its context and the notes again after something changed them. */
function reload(): void {
	refreshQueries(cache, orderKeys.order(id.value), orderKeys.context(id.value), orderKeys.notes(id.value));
}

/** Whether an extension card may show for this user and site. */
function allowed(card: ExtensionCardData): boolean {
	const meta = card.metadata ?? {};
	const capabilities = meta.requires_capabilities ?? meta.requiresCapabilities ?? [];
	const plugins = meta.requires_plugins ?? meta.requiresPlugins ?? [];
	const framework = meta.framework ?? meta.language ?? 'vue';

	return framework !== 'react' && capabilities.every((capability) => session.can(capability)) && plugins.every((plugin) => session.isPluginActive(plugin));
}

watch([order, context], async ([value, data]) => {
	if (!value) {
		return;
	}

	const cards: unknown = await Promise.resolve(applyFilters('flexify-dashboard/orders/detail/sidebar', [], { order: value, context: data }));

	extensionCards.value = Array.isArray(cards) ? (cards as ExtensionCardData[]).filter(allowed) : [];
});

const refunded = computed(() => totalRefunded(order.value));
const netTotal = computed(() => (Number(order.value?.total) || 0) - refunded.value);
const canRefund = computed(() => woo.can('edit_shop_orders') && !!order.value && !STATUSES_WITHOUT_REFUND.includes(order.value.status) && netTotal.value > 0);
const canEditItems = computed(() => woo.can('edit_shop_orders') && !!order.value && EDITABLE_ITEM_STATUSES.includes(order.value.status));
const countryName = (code?: string): string => (countriesQuery.data.value ?? []).find((country) => country.code === code)?.name ?? code ?? '';

function addressLines(address?: Partial<Address> | null): string[] {
	return [
		[address?.first_name, address?.last_name].filter(Boolean).join(' '),
		address?.company,
		address?.address_1,
		address?.address_2,
		[address?.city, address?.state].filter(Boolean).join(' - '),
		address?.postcode,
		address?.country ? countryName(address.country) : '',
	].filter((line): line is string => Boolean(line && String(line).trim()));
}

const mapsUrl = (address?: Partial<Address> | null): string =>
	`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([address?.address_1, address?.address_2, address?.city, address?.state, address?.postcode, address?.country].filter(Boolean).join(', '))}`;

async function changeStatus(status: string): Promise<void> {
	await updateOrder.mutateAsync({ id: id.value, data: { status } });
	toasts.success(sprintf(__('Order marked as %s'), statusLabel(status)));
}

async function trashOrder(): Promise<void> {
	if (!order.value) {
		return;
	}

	const confirmed = await confirm({
		title: __('Move to trash?'),
		message: sprintf(__('%s will be moved to the trash.'), orderTitle(order.value)),
		confirmLabel: __('Move to trash'),
		danger: true,
	});

	if (confirmed && (await bulk.mutateAsync({ ids: [id.value], action: 'trash' }))?.updated?.length) {
		toasts.success(__('Order moved to the trash'));
		await router.push('/');
	}
}

const actionItems = computed<DropdownItem[]>(() => {
	const actions = context.value?.actions ?? [];

	return [
		...actions.map((action) => ({ id: `action:${action.value}`, label: action.label, icon: 'bolt' })),
		...(actions.length ? [{ id: 'sep-actions', label: '', separator: true }] : []),
		{ id: 'print', label: __('Print'), icon: 'printer', to: `/order/${id.value}/print` },
		{ id: 'classic', label: __('Open in classic editor'), icon: 'arrow-up-right', href: context.value?.native_edit_url || classicUrl(id.value) },
		...(woo.can('delete_shop_orders') && order.value?.status !== 'trash' ? [{ id: 'sep', label: '', separator: true }, { id: 'trash', label: __('Move to trash'), icon: 'trash', danger: true }] : []),
	];
});

async function onAction(itemId: string): Promise<void> {
	if (itemId === 'trash') {
		await trashOrder();
		return;
	}

	const action = (context.value?.actions ?? []).find((entry) => `action:${entry.value}` === itemId);

	if (action && (await orderAction.mutateAsync(action.value))?.success) {
		toasts.success(action.label, { title: __('Order action applied') });
	}
}

const itemContext = (item: OrderLineItem) => context.value?.items?.[item.id];
const device = computed(() => String(context.value?.attribution?.device ?? '').toLowerCase());
const deviceIcon = computed(() => (device.value.includes('mobile') ? 'mobile' : device.value.includes('tablet') ? 'tablet' : 'desktop'));
</script>

<template>
	<div class="flex flex-col gap-6 @container">
		<template v-if="orderQuery.isPending.value && id > 0 && !orderQuery.error.value">
			<Skeleton width="14rem" height="2rem" />
			<div class="grid gap-6 @5xl:grid-cols-3">
				<div class="flex flex-col gap-6 @5xl:col-span-2"><Skeleton height="20rem" rounded="card" /><Skeleton height="16rem" rounded="card" /></div>
				<div class="flex flex-col gap-6"><Skeleton height="12rem" rounded="card" /><Skeleton height="14rem" rounded="card" /></div>
			</div>
		</template>

		<!-- The server failed to answer: the order may well exist, so say what happened and offer another try. -->
		<template v-else-if="!order && orderQuery.error.value && !isNotFound(orderQuery.error.value)">
			<PageHeader :title="__('Order')" back @back="goBack('/')" />
			<Notice tone="error" :title="__('The order could not be loaded.')">
				{{ errorMessage(orderQuery.error.value) }}
				<Button variant="outline" size="sm" icon="refresh-cw" class="mt-3" @click="orderQuery.refetch()">{{ __('Try again') }}</Button>
			</Notice>
		</template>

		<template v-else-if="!order">
			<PageHeader :title="__('Order not found')" back @back="goBack('/')" />
			<Card>
				<EmptyState icon="search" :title="__('Order not found')" :description="__('The order may have been deleted or you do not have permission to view it.')">
					<Button icon="arrow-left" variant="outline" to="/">{{ __('Back to orders') }}</Button>
				</EmptyState>
			</Card>
		</template>

		<template v-else>
			<PageHeader :title="orderTitle(order)" back @back="goBack('/')">
				<template #actions>
					<Badge :tone="statusTone(order.status)">{{ statusLabel(order.status) }}</Badge>
					<div class="flex items-center gap-1">
						<IconButton
							icon="chevron-left"
							variant="outline"
							:label="siblings.previous ? sprintf(__('Newer order #%s'), siblings.previous.number) : __('No newer orders')"
							:disabled="!siblings.previous"
							:to="siblings.previous ? `/order/${siblings.previous.id}` : undefined"
						/>
						<IconButton
							icon="chevron-right"
							variant="outline"
							:label="siblings.next ? sprintf(__('Older order #%s'), siblings.next.number) : __('No older orders')"
							:disabled="!siblings.next"
							:to="siblings.next ? `/order/${siblings.next.id}` : undefined"
						/>
					</div>
					<Dropdown :items="actionItems" :label="__('Actions')" sheet @select="onAction">
						<template #trigger="{ toggle, attrs }">
							<Button variant="outline" icon-end="chevron-down" :loading="orderAction.isLoading.value" v-bind="attrs" @click="toggle">{{ __('Actions') }}</Button>
						</template>
					</Dropdown>
					<Button v-if="canEditItems" variant="outline" icon="edit" :to="`/order/${id}/edit`">{{ __('Edit items') }}</Button>
					<Button v-if="canRefund" variant="outline" icon="undo" @click="refundOpen = true">{{ __('Refund') }}</Button>
					<Dropdown :items="statusItems(order.status)" :label="__('Change status')" sheet @select="changeStatus">
						<template #trigger="{ toggle, attrs }">
							<Button icon-end="chevron-down" :loading="updateOrder.isLoading.value" v-bind="attrs" @click="toggle">{{ __('Change status') }}</Button>
						</template>
					</Dropdown>
				</template>
			</PageHeader>

			<p class="-mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-theme-sm text-ui-muted">
				<span class="flex items-center gap-1.5"><Icon icon="calendar" :size="16" />{{ formatDate(order.date_created, true) }}</span>
				<span v-if="order.payment_method_title" class="flex items-center gap-1.5"><Icon icon="credit-card" :size="16" />{{ order.payment_method_title }}</span>
				<span class="flex items-center gap-1.5"><Icon icon="shopping-bag" :size="16" />{{ sprintf(_n('%d item', '%d items', itemsCount(order)), itemsCount(order)) }}</span>
			</p>

			<div class="grid gap-6 @5xl:grid-cols-3">
				<div class="flex min-w-0 flex-col gap-6 @5xl:col-span-2">
					<Card :title="__('Items')" flush>
						<ul class="divide-y divide-ui-border border-t border-ui-border" :aria-label="__('Items')">
							<li v-for="item in order.line_items" :key="item.id" class="flex flex-wrap items-start gap-3 px-5 py-4">
								<Thumb :src="itemContext(item)?.image || item.image?.src" icon="package" />
								<div class="min-w-0 flex-1">
									<a v-if="itemContext(item)?.edit_url" :href="itemContext(item)?.edit_url" class="font-medium text-ui-text hover:text-ui-primary">{{ htmlToText(item.name) }}</a>
									<span v-else class="font-medium text-ui-text">{{ htmlToText(item.name) }}</span>
									<p v-if="item.sku" class="text-theme-xs text-ui-muted">{{ __('SKU') }}: {{ item.sku }}</p>
									<dl v-if="itemContext(item)?.meta?.length" class="mt-1 flex flex-col gap-0.5 text-theme-xs text-ui-muted">
										<div v-for="entry in itemContext(item)?.meta" :key="entry.key" class="flex gap-1">
											<dt class="font-medium">{{ entry.key }}:</dt>
											<dd>{{ entry.value }}</dd>
										</div>
									</dl>
									<p class="mt-1 text-theme-sm text-ui-muted">
										{{ price(item.price, order) }} × {{ item.quantity }}
										<span v-if="Number(itemContext(item)?.refunded_qty)" class="text-ui-danger"><bdi>-{{ itemContext(item)?.refunded_qty }}</bdi></span>
									</p>
								</div>
								<span class="whitespace-nowrap text-right font-medium text-ui-text">
									<span v-if="Number(item.subtotal) > Number(item.total)" class="me-1 text-theme-xs font-normal text-ui-muted line-through">{{ price(item.subtotal, order) }}</span>
									{{ price(item.total, order) }}
								</span>
							</li>
							<li v-for="fee in order.fee_lines" :key="`fee-${fee.id}`" class="flex items-center justify-between gap-3 px-5 py-3 text-theme-sm">
								<span class="flex items-center gap-2 text-ui-text"><Icon icon="plus" :size="16" class="text-ui-muted" />{{ htmlToText(fee.name) }}</span>
								<span class="whitespace-nowrap text-ui-text">{{ price(fee.total, order) }}</span>
							</li>
						</ul>
						<div class="flex flex-col gap-6 border-t border-ui-border px-5 py-5 @3xl:flex-row @3xl:justify-between">
							<div class="flex flex-wrap content-start gap-2">
								<Badge v-for="coupon in order.coupon_lines" :key="coupon.id" icon="tag">{{ coupon.code }}</Badge>
							</div>
							<dl class="flex w-full flex-col gap-2.5 text-theme-sm @3xl:max-w-xs">
								<div class="flex justify-between gap-4 text-ui-muted"><dt>{{ __('Items subtotal') }}</dt><dd class="text-ui-text">{{ price(itemsSubtotal(order), order) }}</dd></div>
								<div v-if="Number(order.discount_total)" class="flex justify-between gap-4 text-ui-muted">
									<dt>{{ __('Coupons') }}</dt>
									<dd class="text-ui-success"><bdi>-{{ price(order.discount_total, order) }}</bdi></dd>
								</div>
								<div v-for="line in order.shipping_lines" :key="`ship-${line.id}`" class="flex justify-between gap-4 text-ui-muted">
									<dt class="truncate">{{ sprintf(__('Shipping: %s'), htmlToText(line.method_title)) }}</dt>
									<dd class="text-ui-text">{{ price(line.total, order) }}</dd>
								</div>
								<div v-if="Number(order.total_tax)" class="flex justify-between gap-4 text-ui-muted"><dt>{{ __('Taxes') }}</dt><dd class="text-ui-text">{{ price(order.total_tax, order) }}</dd></div>
								<div class="flex justify-between gap-4 border-t border-ui-border pt-2.5 text-theme-md font-semibold text-ui-text"><dt>{{ __('Order total') }}</dt><dd>{{ price(order.total, order) }}</dd></div>
								<template v-if="refunded">
									<div class="flex justify-between gap-4 text-ui-danger"><dt>{{ __('Refunded') }}</dt><dd><bdi>-{{ price(refunded, order) }}</bdi></dd></div>
									<div class="flex justify-between gap-4 font-semibold text-ui-text"><dt>{{ __('Net payment') }}</dt><dd>{{ price(netTotal, order) }}</dd></div>
								</template>
								<template v-if="context?.cogs">
									<div class="flex justify-between gap-4 border-t border-ui-border pt-2.5 text-ui-muted"><dt>{{ __('Cost of goods') }}</dt><dd class="text-ui-text">{{ price(context.cogs.cost, order) }}</dd></div>
									<div class="flex justify-between gap-4 text-ui-muted">
										<dt>{{ __('Margin') }}</dt>
										<dd :class="context.cogs.margin < 0 ? 'text-ui-danger' : 'text-ui-success'">{{ price(context.cogs.margin, order) }}</dd>
									</div>
								</template>
							</dl>
						</div>
						<div v-if="order.refunds?.length" class="border-t border-ui-border px-5 py-4">
							<h4 class="mb-2 text-theme-sm font-semibold text-ui-text">{{ __('Refunds') }}</h4>
							<ul class="flex flex-col gap-1.5">
								<li v-for="refund in order.refunds" :key="refund.id" class="flex items-center justify-between gap-4 text-theme-sm">
									<span class="text-ui-muted">{{ sprintf(__('Refund #%s'), refund.id) }}<template v-if="refund.reason"> — {{ refund.reason }}</template></span>
									<span class="whitespace-nowrap text-ui-danger">{{ price(refund.total, order) }}</span>
								</li>
							</ul>
						</div>
					</Card>

					<Card v-if="order.customer_note" :title="__('Customer note')">
						<p class="whitespace-pre-line text-theme-sm text-ui-text">{{ order.customer_note }}</p>
					</Card>

					<OrderNotes :order-id="order.id" />
				</div>

				<div class="flex min-w-0 flex-col gap-6">
					<Card :title="__('Customer')">
						<template v-if="context?.customer?.profile_url" #actions>
							<IconButton icon="arrow-up-right" :label="__('View profile')" :href="context.customer.profile_url" />
						</template>
						<div class="flex items-center gap-3">
							<Avatar :src="context?.customer?.avatar || ''" :name="customerName(order)" :size="48" />
							<div class="min-w-0">
								<p class="truncate font-medium text-ui-text">{{ customerName(order) }}</p>
								<p class="text-theme-xs text-ui-muted">{{ order.customer_id ? __('Registered customer') : __('Guest') }}</p>
							</div>
						</div>
						<div v-if="context?.customer" class="mt-4 grid grid-cols-2 gap-3">
							<div class="rounded-xl bg-ui-surface-muted px-3 py-2.5">
								<p class="text-theme-xs text-ui-muted">{{ __('Orders') }}</p>
								<p class="font-semibold text-ui-text">{{ Number(context.customer.orders_count || 0).toLocaleString() }}</p>
							</div>
							<div v-if="context.customer.total_spent !== null" class="rounded-xl bg-ui-surface-muted px-3 py-2.5">
								<p class="text-theme-xs text-ui-muted">{{ __('Total spent') }}</p>
								<p class="truncate font-semibold text-ui-text">{{ price(context.customer.total_spent, order) }}</p>
							</div>
						</div>
						<ul class="mt-4 flex flex-col gap-2 text-theme-sm">
							<li v-if="order.billing?.email" class="flex items-center gap-2">
								<Icon icon="envelope" :size="16" class="shrink-0 text-ui-muted" />
								<a :href="`mailto:${order.billing.email}`" dir="ltr" class="inline-flex min-h-8 items-center truncate text-ui-primary hover:underline">{{ order.billing.email }}</a>
							</li>
							<li v-if="order.billing?.phone" class="flex items-center gap-2">
								<Icon icon="phone" :size="16" class="shrink-0 text-ui-muted" />
								<a :href="`tel:${order.billing.phone}`" dir="ltr" class="inline-flex min-h-8 items-center text-ui-primary hover:underline">{{ order.billing.phone }}</a>
							</li>
						</ul>
					</Card>

					<Card :title="__('Billing address')">
						<template #actions>
							<IconButton icon="edit" :label="__('Edit billing address')" @click="addressModal = { open: true, type: 'billing' }" />
						</template>
						<address v-if="addressLines(order.billing).length" class="flex flex-col gap-0.5 text-theme-sm not-italic text-ui-muted">
							<span v-for="(line, index) in addressLines(order.billing)" :key="index">{{ line }}</span>
						</address>
						<p v-else class="text-theme-sm text-ui-muted">{{ __('No billing address.') }}</p>
					</Card>

					<Card :title="__('Shipping address')">
						<template #actions>
							<IconButton v-if="hasShippingAddress(order)" icon="location-pin" :label="__('View on map')" :href="mapsUrl(order.shipping)" target="_blank" rel="noopener noreferrer" />
							<IconButton icon="edit" :label="__('Edit shipping address')" @click="addressModal = { open: true, type: 'shipping' }" />
						</template>
						<address v-if="hasShippingAddress(order)" class="flex flex-col gap-0.5 text-theme-sm not-italic text-ui-muted">
							<span v-for="(line, index) in addressLines(order.shipping)" :key="index">{{ line }}</span>
						</address>
						<p v-else class="text-theme-sm text-ui-muted">{{ __('No shipping address set.') }}</p>
						<p v-for="line in order.shipping_lines" :key="line.id" class="mt-3 flex items-center gap-2 rounded-xl bg-ui-surface-muted px-3 py-2 text-theme-sm text-ui-text">
							<Icon icon="truck" :size="16" class="shrink-0 text-ui-muted" />
							<span class="truncate">{{ htmlToText(line.method_title) }}</span>
						</p>
					</Card>

					<Card :title="__('Payment')">
						<dl class="flex flex-col gap-3 text-theme-sm">
							<div class="flex justify-between gap-4"><dt class="text-ui-muted">{{ __('Method') }}</dt><dd class="text-right text-ui-text">{{ order.payment_method_title || '—' }}</dd></div>
							<div class="flex justify-between gap-4">
								<dt class="text-ui-muted">{{ __('Paid on') }}</dt>
								<dd class="text-right text-ui-text">{{ order.date_paid ? formatDate(order.date_paid, true) : __('Not paid') }}</dd>
							</div>
							<div v-if="context?.payment?.transaction_id" class="flex justify-between gap-4">
								<dt class="text-ui-muted">{{ __('Transaction ID') }}</dt>
								<dd class="min-w-0 text-right">
									<a v-if="context.payment.transaction_url" :href="context.payment.transaction_url" target="_blank" rel="noopener noreferrer" class="break-all text-ui-primary hover:underline">{{ context.payment.transaction_id }}</a>
									<span v-else class="break-all text-ui-text">{{ context.payment.transaction_id }}</span>
								</dd>
							</div>
						</dl>
					</Card>

					<Card v-if="context?.attribution || context?.customer?.ip_address" :title="__('Order attribution')">
						<dl class="flex flex-col gap-3 text-theme-sm">
							<div v-if="context.attribution" class="flex justify-between gap-4">
								<dt class="text-ui-muted">{{ __('Origin') }}</dt>
								<dd class="text-right text-ui-text">{{ context.attribution.label }}<template v-if="context.attribution.source"> · {{ context.attribution.source }}</template></dd>
							</div>
							<div v-if="context.attribution?.device" class="flex justify-between gap-4">
								<dt class="text-ui-muted">{{ __('Device') }}</dt>
								<dd class="flex items-center gap-1.5 text-ui-text"><Icon :icon="deviceIcon" :size="16" class="text-ui-muted" />{{ context.attribution.device }}</dd>
							</div>
							<div v-if="context.customer?.ip_address" class="flex justify-between gap-4">
								<dt class="text-ui-muted">{{ __('IP address') }}</dt>
								<dd class="text-right text-ui-text">{{ context.customer.ip_address }}</dd>
							</div>
						</dl>
					</Card>

					<Card v-if="context?.checkout_fields?.length" :title="__('Checkout fields')">
						<dl class="flex flex-col gap-3 text-theme-sm">
							<div v-for="(field, index) in context.checkout_fields" :key="`${field.group}-${index}`">
								<dt class="text-theme-xs text-ui-muted">{{ field.label }}</dt>
								<dd class="break-words text-ui-text">{{ field.value || '—' }}</dd>
							</div>
						</dl>
					</Card>

					<SubscriptionsCard v-if="woo.data.subscriptions" :order-id="order.id" />

					<FulfillmentsCard v-if="woo.has('fulfillments') && woo.has('rest-api-v4')" :order-id="order.id" :native-url="context?.native_edit_url ?? ''" />

					<Card v-if="context?.custom_fields?.length" :title="__('Custom fields')">
						<dl class="flex flex-col gap-3 text-theme-sm">
							<div v-for="(field, index) in context.custom_fields" :key="`${field.key}-${index}`">
								<dt class="text-theme-xs text-ui-muted">{{ field.key }}</dt>
								<dd class="break-words text-ui-text">{{ field.value || '—' }}</dd>
							</div>
						</dl>
					</Card>

					<ExtensionCard v-for="(card, index) in extensionCards" :key="card.metadata?.id || `extension-${index}`" :card="card" :order="order" :context="context" />
				</div>
			</div>

			<RefundModal v-model:open="refundOpen" :order="order" :items="context?.items ?? {}" :supports-gateway-refund="Boolean(context?.payment?.supports_refunds)" @refunded="reload" />
			<AddressModal v-model:open="addressModal.open" :order="order" :type="addressModal.type" @saved="reload" />
		</template>
	</div>
</template>
