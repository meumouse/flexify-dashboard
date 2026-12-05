<script setup lang="ts">
import { useQueryCache } from '@pinia/colada';
import { computed, defineAsyncComponent, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useConfirm } from '@/composables/useConfirm';
import { useFragments } from '@/composables/useFragments';
import { useScreenLayout, type LayoutCard } from '@/composables/useScreenLayout';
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
import CardArranger from '@/ui/CardArranger.vue';
import CardColumns from '@/ui/CardColumns.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import ExtensionFragment from '@/ui/ExtensionFragment.vue';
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
import AttributionCard from './AttributionCard.vue';
import CustomerHistoryCard from './CustomerHistoryCard.vue';
import ExtensionCard from './ExtensionCard.vue';
import FulfillmentsCard from './FulfillmentsCard.vue';
import OrderNotes from './OrderNotes.vue';
import OrderPanelCard from './OrderPanelCard.vue';
import RefundModal from './RefundModal.vue';
import { customerName, formatDate, hasShippingAddress, itemsCount, itemsSubtotal, orderTitle, totalRefunded } from './orderFormat';
import { useOrderHelpers } from './useOrderHelpers';
import { refreshQueries } from '@/core/queries';

/** Everything about one order: items, totals, refunds, notes, customer, addresses, payment and origin. */

// Only fetched on a store with WooCommerce Subscriptions.
const SubscriptionsCard = defineAsyncComponent(() => import('../subscriptions/SubscriptionsCard.vue'));

const STATUSES_WITHOUT_REFUND = ['pending', 'failed', 'cancelled', 'checkout-draft', 'trash'];
const EDITABLE_ITEM_STATUSES = ['pending', 'on-hold', 'checkout-draft'];

/** Hooks of WooCommerce's totals, in its order: what they print is drawn under the panel's own totals. */
const TOTAL_SLOTS = ['totals_after_discount', 'totals_after_shipping', 'totals_after_tax', 'totals_after_total', 'totals_after_refunded'];

/** Hooks of WooCommerce's items table that print between its groups of rows, in its order. */
const ITEM_SLOTS = ['items_after_line_items', 'items_after_fees', 'items_after_shipping', 'items_after_refunds'];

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

// What extensions print on the hooks of WooCommerce's own order screen, each in the place of its hook.
const fragments = useFragments(() => ({ region: 'order', id: id.value }), { rootKey: () => orderKeys.order(id.value), enabled: () => id.value > 0 });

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

/** An extension card keeps a place only when it names itself: an index would move another card the day the list changes. */
const extensionCardId = (card: ExtensionCardData): string => (card.metadata?.id ? `extension:${card.metadata.id}` : '');

// The items and their totals are the order itself: they move, but always show.
const layout = useScreenLayout('order', (): LayoutCard[] => {
	const value = order.value;
	const data = context.value;

	if (!value) {
		return [];
	}

	return [
		{ id: 'items', label: __('Items'), column: 'main', fixed: true },
		...(fragments.slot('after_order_details') || fragments.slot('actions_start') || fragments.slot('actions_end') ? [{ id: 'more', label: __('More about this order'), column: 'main' as const }] : []),
		...(value.customer_note ? [{ id: 'customer_note', label: __('Customer note'), column: 'main' as const }] : []),
		{ id: 'notes', label: __('Order notes'), column: 'main' },
		{ id: 'customer', label: __('Customer'), column: 'side' },
		...(data?.customer_history ? [{ id: 'customer_history', label: __('Customer history'), column: 'side' as const }] : []),
		{ id: 'billing', label: __('Billing address'), column: 'side' },
		{ id: 'shipping', label: __('Shipping address'), column: 'side' },
		{ id: 'payment', label: __('Payment'), column: 'side' },
		...(data?.attribution || data?.customer?.ip_address ? [{ id: 'attribution', label: __('Order attribution'), column: 'side' as const }] : []),
		...(data?.checkout_fields?.length ? [{ id: 'checkout_fields', label: __('Checkout fields'), column: 'side' as const }] : []),
		...(data?.panels ?? []).map((panel) => ({ id: `panel:${panel.id}`, label: panel.title, column: 'side' as const })),
		...(woo.data.subscriptions ? [{ id: 'subscriptions', label: __('Subscriptions'), column: 'side' as const }] : []),
		...(woo.has('fulfillments') && woo.has('rest-api-v4') ? [{ id: 'fulfillments', label: __('Fulfillments'), column: 'side' as const }] : []),
		...(data?.custom_fields?.length ? [{ id: 'custom_fields', label: __('Custom fields'), column: 'side' as const }] : []),
		...extensionCards.value
			.filter((card) => extensionCardId(card))
			.map((card) => ({ id: extensionCardId(card), label: card.title || card.metadata?.id || '', column: 'side' as const })),
	];
});
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
		<template v-if="orderQuery.isPending.value && id > 0 && !orderQuery.error.value">
			<Skeleton width="14rem" height="2rem" />
			<div class="fd:grid fd:gap-6 fd:@5xl:grid-cols-3">
				<div class="fd:flex fd:flex-col fd:gap-6 fd:@5xl:col-span-2"><Skeleton height="20rem" rounded="card" /><Skeleton height="16rem" rounded="card" /></div>
				<div class="fd:flex fd:flex-col fd:gap-6"><Skeleton height="12rem" rounded="card" /><Skeleton height="14rem" rounded="card" /></div>
			</div>
		</template>

		<!-- The server failed to answer: the order may well exist, so say what happened and offer another try. -->
		<template v-else-if="!order && orderQuery.error.value && !isNotFound(orderQuery.error.value)">
			<PageHeader :title="__('Order')" back @back="goBack('/')" />
			<Notice tone="error" :title="__('The order could not be loaded.')">
				{{ errorMessage(orderQuery.error.value) }}
				<Button variant="outline" size="sm" icon="refresh-cw" class="fd:mt-3" @click="orderQuery.refetch()">{{ __('Try again') }}</Button>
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
					<div class="fd:flex fd:items-center fd:gap-1">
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
					<CardArranger :cards="layout.arranger.value" @toggle="layout.toggle" @step="layout.step" @reset="layout.reset" />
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

			<p class="fd:-mt-3 fd:flex fd:flex-wrap fd:items-center fd:gap-x-4 fd:gap-y-1 fd:text-theme-sm fd:text-ui-muted">
				<span class="fd:flex fd:items-center fd:gap-1.5"><Icon icon="calendar" :size="16" />{{ formatDate(order.date_created, true) }}</span>
				<span v-if="order.payment_method_title" class="fd:flex fd:items-center fd:gap-1.5"><Icon icon="credit-card" :size="16" />{{ order.payment_method_title }}</span>
				<span class="fd:flex fd:items-center fd:gap-1.5"><Icon icon="shopping-bag" :size="16" />{{ sprintf(_n('%d item', '%d items', itemsCount(order)), itemsCount(order)) }}</span>
			</p>

			<ExtensionFragment name="header_right" :html="fragments.slot('header_right')" />

			<CardColumns :columns="layout.columns.value" :labels="layout.labels.value" :hidden="layout.hidden.value" @arrange="layout.arrange">
				<template #items>
					<Card :title="__('Items')" flush>
						<ul class="fd:divide-y fd:divide-ui-border fd:border-t fd:border-ui-border" :aria-label="__('Items')">
							<li v-for="item in order.line_items" :key="item.id" class="fd:flex fd:flex-wrap fd:items-start fd:gap-3 fd:px-5 fd:py-4">
								<Thumb :src="itemContext(item)?.image || item.image?.src" icon="package" />
								<div class="fd:min-w-0 fd:flex-1">
									<a v-if="itemContext(item)?.edit_url" :href="itemContext(item)?.edit_url" class="fd:font-medium fd:text-ui-text fd:hover:text-ui-primary">{{ htmlToText(item.name) }}</a>
									<span v-else class="fd:font-medium fd:text-ui-text">{{ htmlToText(item.name) }}</span>
									<p v-if="item.sku" class="fd:text-theme-xs fd:text-ui-muted">{{ __('SKU') }}: {{ item.sku }}</p>
									<dl v-if="itemContext(item)?.meta?.length" class="fd:mt-1 fd:flex fd:flex-col fd:gap-0.5 fd:text-theme-xs fd:text-ui-muted">
										<div v-for="entry in itemContext(item)?.meta" :key="entry.key" class="fd:flex fd:gap-1">
											<dt class="fd:font-medium">{{ entry.key }}:</dt>
											<dd>{{ entry.value }}</dd>
										</div>
									</dl>
									<ExtensionFragment :name="`item_${item.id}_before`" :html="fragments.slot(`item_${item.id}_before`)" class="fd:mt-1" />
									<ExtensionFragment :name="`item_${item.id}_after`" :html="fragments.slot(`item_${item.id}_after`)" class="fd:mt-1" />
									<p class="fd:mt-1 fd:text-theme-sm fd:text-ui-muted">
										{{ price(item.price, order) }} × {{ item.quantity }}
										<span v-if="Number(itemContext(item)?.refunded_qty)" class="fd:text-ui-danger"><bdi>-{{ itemContext(item)?.refunded_qty }}</bdi></span>
									</p>
								</div>
								<span class="fd:whitespace-nowrap fd:text-right fd:font-medium fd:text-ui-text">
									<span v-if="Number(item.subtotal) > Number(item.total)" class="fd:me-1 fd:text-theme-xs fd:font-normal fd:text-ui-muted fd:line-through">{{ price(item.subtotal, order) }}</span>
									{{ price(item.total, order) }}
								</span>
							</li>
							<li v-for="fee in order.fee_lines" :key="`fee-${fee.id}`" class="fd:flex fd:items-center fd:justify-between fd:gap-3 fd:px-5 fd:py-3 fd:text-theme-sm">
								<span class="fd:flex fd:min-w-0 fd:flex-col">
									<span class="fd:flex fd:items-center fd:gap-2 fd:text-ui-text"><Icon icon="plus" :size="16" class="fd:text-ui-muted" />{{ htmlToText(fee.name) }}</span>
									<ExtensionFragment :name="`item_${fee.id}_after`" :html="fragments.slot(`item_${fee.id}_after`)" />
								</span>
								<span class="fd:whitespace-nowrap fd:text-ui-text">{{ price(fee.total, order) }}</span>
							</li>
							<template v-for="slot in ITEM_SLOTS" :key="slot">
								<ExtensionFragment v-if="fragments.slot(slot)" as="li" :name="slot" :html="fragments.slot(slot)" class="fd:px-5 fd:py-3" />
							</template>
						</ul>
						<div class="fd:flex fd:flex-col fd:gap-6 fd:border-t fd:border-ui-border fd:px-5 fd:py-5 fd:@3xl:flex-row fd:@3xl:justify-between">
							<div class="fd:flex fd:flex-wrap fd:content-start fd:gap-2">
								<Badge v-for="coupon in order.coupon_lines" :key="coupon.id" icon="tag">{{ coupon.code }}</Badge>
							</div>
							<div class="fd:flex fd:w-full fd:flex-col fd:gap-2.5 fd:@3xl:max-w-xs">
							<dl class="fd:flex fd:w-full fd:flex-col fd:gap-2.5 fd:text-theme-sm">
								<div class="fd:flex fd:justify-between fd:gap-4 fd:text-ui-muted"><dt>{{ __('Items subtotal') }}</dt><dd class="fd:text-ui-text">{{ price(itemsSubtotal(order), order) }}</dd></div>
								<div v-if="Number(order.discount_total)" class="fd:flex fd:justify-between fd:gap-4 fd:text-ui-muted">
									<dt>{{ __('Coupons') }}</dt>
									<dd class="fd:text-ui-success"><bdi>-{{ price(order.discount_total, order) }}</bdi></dd>
								</div>
								<div v-for="line in order.shipping_lines" :key="`ship-${line.id}`" class="fd:flex fd:justify-between fd:gap-4 fd:text-ui-muted">
									<dt class="fd:truncate">{{ sprintf(__('Shipping: %s'), htmlToText(line.method_title)) }}</dt>
									<dd class="fd:text-ui-text">{{ price(line.total, order) }}</dd>
								</div>
								<div v-if="Number(order.total_tax)" class="fd:flex fd:justify-between fd:gap-4 fd:text-ui-muted"><dt>{{ __('Taxes') }}</dt><dd class="fd:text-ui-text">{{ price(order.total_tax, order) }}</dd></div>
								<div class="fd:flex fd:justify-between fd:gap-4 fd:border-t fd:border-ui-border fd:pt-2.5 fd:text-theme-md fd:font-semibold fd:text-ui-text"><dt>{{ __('Order total') }}</dt><dd>{{ price(order.total, order) }}</dd></div>
								<template v-if="refunded">
									<div class="fd:flex fd:justify-between fd:gap-4 fd:text-ui-danger"><dt>{{ __('Refunded') }}</dt><dd><bdi>-{{ price(refunded, order) }}</bdi></dd></div>
									<div class="fd:flex fd:justify-between fd:gap-4 fd:font-semibold fd:text-ui-text"><dt>{{ __('Net payment') }}</dt><dd>{{ price(netTotal, order) }}</dd></div>
								</template>
								<template v-if="context?.cogs">
									<div class="fd:flex fd:justify-between fd:gap-4 fd:border-t fd:border-ui-border fd:pt-2.5 fd:text-ui-muted"><dt>{{ __('Cost of goods') }}</dt><dd class="fd:text-ui-text">{{ price(context.cogs.cost, order) }}</dd></div>
									<div class="fd:flex fd:justify-between fd:gap-4 fd:text-ui-muted">
										<dt>{{ __('Margin') }}</dt>
										<dd :class="context.cogs.margin < 0 ? 'fd:text-ui-danger' : 'fd:text-ui-success'">{{ price(context.cogs.margin, order) }}</dd>
									</div>
								</template>
							</dl>
							<!-- The rows plugins print in the native totals come as table rows, which a description list cannot hold: they follow it. -->
							<ExtensionFragment v-for="slot in TOTAL_SLOTS" :key="slot" :name="slot" :html="fragments.slot(slot)" />
							</div>
						</div>
						<div v-if="order.refunds?.length" class="fd:border-t fd:border-ui-border fd:px-5 fd:py-4">
							<h4 class="fd:mb-2 fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ __('Refunds') }}</h4>
							<ul class="fd:flex fd:flex-col fd:gap-1.5">
								<li v-for="refund in order.refunds" :key="refund.id" class="fd:flex fd:items-center fd:justify-between fd:gap-4 fd:text-theme-sm">
									<span class="fd:text-ui-muted">{{ sprintf(__('Refund #%s'), refund.id) }}<template v-if="refund.reason"> — {{ refund.reason }}</template></span>
									<span class="fd:whitespace-nowrap fd:text-ui-danger">{{ price(refund.total, order) }}</span>
								</li>
							</ul>
						</div>
					</Card>
				</template>

				<template #more>
					<Card v-if="fragments.slot('after_order_details') || fragments.slot('actions_start') || fragments.slot('actions_end')" :title="__('More about this order')">
						<div class="fd:flex fd:flex-col fd:gap-3">
							<ExtensionFragment name="after_order_details" :html="fragments.slot('after_order_details')" />
							<ExtensionFragment name="actions_start" :html="fragments.slot('actions_start')" />
							<ExtensionFragment name="actions_end" :html="fragments.slot('actions_end')" />
						</div>
					</Card>
				</template>

				<template #customer_note>
					<Card v-if="order.customer_note" :title="__('Customer note')">
						<p class="fd:whitespace-pre-line fd:text-theme-sm fd:text-ui-text">{{ order.customer_note }}</p>
					</Card>
				</template>

				<template #notes>
					<OrderNotes :order-id="order.id" />
				</template>

				<template #customer>
					<Card :title="__('Customer')">
						<template v-if="context?.customer?.profile_url" #actions>
							<IconButton icon="arrow-up-right" :label="__('View profile')" :href="context.customer.profile_url" />
						</template>
						<div class="fd:flex fd:items-center fd:gap-3">
							<Avatar :src="context?.customer?.avatar || ''" :name="customerName(order)" :size="48" />
							<div class="fd:min-w-0">
								<p class="fd:truncate fd:font-medium fd:text-ui-text">{{ customerName(order) }}</p>
								<p class="fd:text-theme-xs fd:text-ui-muted">{{ order.customer_id ? __('Registered customer') : __('Guest') }}</p>
							</div>
						</div>
						<ul class="fd:mt-4 fd:flex fd:flex-col fd:gap-2 fd:text-theme-sm">
							<li v-if="order.billing?.email" class="fd:flex fd:items-center fd:gap-2">
								<Icon icon="envelope" :size="16" class="fd:shrink-0 fd:text-ui-muted" />
								<a :href="`mailto:${order.billing.email}`" dir="ltr" class="fd:inline-flex fd:min-h-8 fd:items-center fd:truncate fd:text-ui-primary fd:hover:underline">{{ order.billing.email }}</a>
							</li>
							<li v-if="order.billing?.phone" class="fd:flex fd:items-center fd:gap-2">
								<Icon icon="phone" :size="16" class="fd:shrink-0 fd:text-ui-muted" />
								<a :href="`tel:${order.billing.phone}`" dir="ltr" class="fd:inline-flex fd:min-h-8 fd:items-center fd:text-ui-primary fd:hover:underline">{{ order.billing.phone }}</a>
							</li>
						</ul>
					</Card>
				</template>

				<template #customer_history>
					<CustomerHistoryCard v-if="context?.customer_history" :history="context.customer_history" :order="order" />
				</template>

				<template #billing>
					<Card :title="__('Billing address')">
						<template #actions>
							<IconButton icon="edit" :label="__('Edit billing address')" @click="addressModal = { open: true, type: 'billing' }" />
						</template>
						<address v-if="addressLines(order.billing).length" class="fd:flex fd:flex-col fd:gap-0.5 fd:text-theme-sm fd:not-italic fd:text-ui-muted">
							<span v-for="(line, index) in addressLines(order.billing)" :key="index">{{ line }}</span>
						</address>
						<p v-else class="fd:text-theme-sm fd:text-ui-muted">{{ __('No billing address.') }}</p>
						<ExtensionFragment name="after_billing_address" :html="fragments.slot('after_billing_address')" class="fd:mt-3" />
					</Card>
				</template>

				<template #shipping>
					<Card :title="__('Shipping address')">
						<template #actions>
							<IconButton v-if="hasShippingAddress(order)" icon="location-pin" :label="__('View on map')" :href="mapsUrl(order.shipping)" target="_blank" rel="noopener noreferrer" />
							<IconButton icon="edit" :label="__('Edit shipping address')" @click="addressModal = { open: true, type: 'shipping' }" />
						</template>
						<address v-if="hasShippingAddress(order)" class="fd:flex fd:flex-col fd:gap-0.5 fd:text-theme-sm fd:not-italic fd:text-ui-muted">
							<span v-for="(line, index) in addressLines(order.shipping)" :key="index">{{ line }}</span>
						</address>
						<p v-else class="fd:text-theme-sm fd:text-ui-muted">{{ __('No shipping address set.') }}</p>
						<p v-for="line in order.shipping_lines" :key="line.id" class="fd:mt-3 fd:flex fd:items-center fd:gap-2 fd:rounded-xl fd:bg-ui-surface-muted fd:px-3 fd:py-2 fd:text-theme-sm fd:text-ui-text">
							<Icon icon="truck" :size="16" class="fd:shrink-0 fd:text-ui-muted" />
							<span class="fd:truncate">{{ htmlToText(line.method_title) }}</span>
						</p>
						<ExtensionFragment name="after_shipping_address" :html="fragments.slot('after_shipping_address')" class="fd:mt-3" />
					</Card>
				</template>

				<template #payment>
					<Card :title="__('Payment')">
						<dl class="fd:flex fd:flex-col fd:gap-3 fd:text-theme-sm">
							<div class="fd:flex fd:justify-between fd:gap-4"><dt class="fd:text-ui-muted">{{ __('Method') }}</dt><dd class="fd:text-right fd:text-ui-text">{{ order.payment_method_title || '—' }}</dd></div>
							<div class="fd:flex fd:justify-between fd:gap-4">
								<dt class="fd:text-ui-muted">{{ __('Paid on') }}</dt>
								<dd class="fd:text-right fd:text-ui-text">{{ order.date_paid ? formatDate(order.date_paid, true) : __('Not paid') }}</dd>
							</div>
							<div v-if="context?.payment?.transaction_id" class="fd:flex fd:justify-between fd:gap-4">
								<dt class="fd:text-ui-muted">{{ __('Transaction ID') }}</dt>
								<dd class="fd:min-w-0 fd:text-right">
									<a v-if="context.payment.transaction_url" :href="context.payment.transaction_url" target="_blank" rel="noopener noreferrer" class="fd:break-all fd:text-ui-primary fd:hover:underline">{{ context.payment.transaction_id }}</a>
									<span v-else class="fd:break-all fd:text-ui-text">{{ context.payment.transaction_id }}</span>
								</dd>
							</div>
						</dl>
						<ExtensionFragment name="after_payment_info" :html="fragments.slot('after_payment_info')" class="fd:mt-3" />
					</Card>
				</template>

				<template #attribution>
					<AttributionCard v-if="context?.attribution || context?.customer?.ip_address" :attribution="context.attribution" :ip-address="context.customer?.ip_address" />
				</template>

				<template #checkout_fields>
					<Card v-if="context?.checkout_fields?.length" :title="__('Checkout fields')">
						<dl class="fd:flex fd:flex-col fd:gap-3 fd:text-theme-sm">
							<div v-for="(field, index) in context.checkout_fields" :key="`${field.group}-${index}`">
								<dt class="fd:text-theme-xs fd:text-ui-muted">{{ field.label }}</dt>
								<dd class="fd:break-words fd:text-ui-text">{{ field.value || '—' }}</dd>
							</div>
						</dl>
					</Card>
				</template>

				<template v-for="panel in context?.panels ?? []" :key="panel.id" #[`panel:${panel.id}`]>
					<OrderPanelCard :panel="panel" :order-id="order.id" :classic-url="context?.native_edit_url || classicUrl(id)" />
				</template>

				<template #subscriptions>
					<SubscriptionsCard v-if="woo.data.subscriptions" :order-id="order.id" />
				</template>

				<template #fulfillments>
					<FulfillmentsCard v-if="woo.has('fulfillments') && woo.has('rest-api-v4')" :order-id="order.id" :native-url="context?.native_edit_url ?? ''" />
				</template>

				<template #custom_fields>
					<Card v-if="context?.custom_fields?.length" :title="__('Custom fields')">
						<dl class="fd:flex fd:flex-col fd:gap-3 fd:text-theme-sm">
							<div v-for="(field, index) in context.custom_fields" :key="`${field.key}-${index}`">
								<dt class="fd:text-theme-xs fd:text-ui-muted">{{ field.key }}</dt>
								<dd class="fd:break-words fd:text-ui-text">{{ field.value || '—' }}</dd>
							</div>
						</dl>
					</Card>
				</template>

				<template v-for="card in extensionCards.filter((entry) => extensionCardId(entry))" :key="extensionCardId(card)" #[extensionCardId(card)]>
					<ExtensionCard :card="card" :order="order" :context="context" />
				</template>

				<!-- A card that does not name itself cannot keep a place: it closes the sidebar. -->
				<template #side-end>
					<ExtensionCard v-for="(card, index) in extensionCards.filter((entry) => !extensionCardId(entry))" :key="`extension-${index}`" :card="card" :order="order" :context="context" />
				</template>
			</CardColumns>

			<RefundModal v-model:open="refundOpen" :order="order" :items="context?.items ?? {}" :supports-gateway-refund="Boolean(context?.payment?.supports_refunds)" @refunded="reload" />
			<AddressModal v-model:open="addressModal.open" :order="order" :type="addressModal.type" @saved="reload" />
		</template>
	</div>
</template>
