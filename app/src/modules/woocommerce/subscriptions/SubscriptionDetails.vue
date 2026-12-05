<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useCardVisibility, type ScreenCard } from '@/composables/useCardVisibility';
import { useConfirm } from '@/composables/useConfirm';
import { useFragments } from '@/composables/useFragments';
import { useToasts } from '@/composables/useToasts';
import { errorMessage, isNotFound } from '@/core/errors';
import { htmlToText } from '@/core/html';
import { __, _n, sprintf } from '@/core/i18n';
import Avatar from '@/ui/Avatar.vue';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import ExtensionFragment from '@/ui/ExtensionFragment.vue';
import Icon from '@/ui/icons/Icon.vue';
import IconButton from '@/ui/IconButton.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Skeleton from '@/ui/Skeleton.vue';
import type { Address } from '@/shared/woo/types';
import { actionNeedsConfirmation, subscriptionStatusTone, type SubscriptionAction } from '@/shared/woo/subscriptions';
import Thumb from '../components/Thumb.vue';
import OrderNotes from '../orders/OrderNotes.vue';
import { formatDate } from '../orders/orderFormat';
import { useCountries } from '../queries';
import { useGoBack } from '../shared/routeFilters';
import { useWooStore } from '../store';
import { subscriptionKeys, useSubscription, useSubscriptionAction, useSubscriptionContext } from './queries';
import { ACTION_ICONS, actionLabel, useSubscriptionStatusActions } from './useSubscriptionActions';

/**
 * Everything about one subscription: its items and recurring total, the schedule, the orders it made,
 * the payment, the customer, the notes, and what the plugin allows to do with it now.
 */

const woo = useWooStore();
const route = useRoute();
const goBack = useGoBack();
const confirm = useConfirm();
const toasts = useToasts();
const statusActions = useSubscriptionStatusActions();

const id = computed(() => Number(route.params.id) || 0);
const subscriptionQuery = useSubscription(id);
const contextQuery = useSubscriptionContext(id);
const countriesQuery = useCountries();
const subscriptionAction = useSubscriptionAction(id);

// What extensions print on the hooks of the native subscription screen, which are the order's.
const fragments = useFragments(() => ({ region: 'order', id: id.value }), { rootKey: () => subscriptionKeys.subscription(id.value), enabled: () => id.value > 0 });

const subscription = computed(() => subscriptionQuery.data.value ?? null);
const context = computed(() => contextQuery.data.value ?? null);
const row = computed(() => context.value?.row ?? null);
const site = woo.data.subscriptions?.site;

const statusLabels = new Map((woo.data.subscriptions?.statuses ?? []).map((status) => [status.value, status.label]));
const statusLabel = (status: string) => statusLabels.get(status) ?? status;
const title = computed(() => sprintf(__('Subscription #%s'), subscription.value?.number ?? String(id.value)));

// The items and their totals are the subscription itself, so they always show.
const cards = useCardVisibility('subscription', (): ScreenCard[] => [
	{ id: 'related_orders', label: __('Related orders') },
	...(fragments.slot('after_order_details') ? [{ id: 'more', label: __('More about this subscription') }] : []),
	...(subscription.value?.customer_note ? [{ id: 'customer_note', label: __('Customer note') }] : []),
	{ id: 'notes', label: __('Order notes') },
	{ id: 'schedule', label: __('Schedule') },
	{ id: 'payment', label: __('Payment') },
	{ id: 'customer', label: __('Customer') },
	...(context.value?.recipient ? [{ id: 'recipient', label: __('Gift recipient') }] : []),
	{ id: 'billing', label: __('Billing address') },
	{ id: 'shipping', label: __('Shipping address') },
]);

const RELATIONS: Record<string, string> = {
	parent: __('Parent order'),
	renewal: __('Renewal order'),
	switch: __('Switch order'),
	resubscribe: __('Resubscribe order'),
};

/** The orders screen, where a related order opens. */
const orderUrl = (orderId: number) => `${woo.data.urls.orders ?? ''}#/order/${orderId}`;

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

const customerName = computed(() => {
	const billing = subscription.value?.billing;

	return [billing?.first_name, billing?.last_name].filter(Boolean).join(' ') || row.value?.customer.name || billing?.email || __('Guest');
});

const schedule = computed(() => {
	const dates = row.value?.dates;

	return [
		{ key: 'start', label: __('Start'), value: dates?.start },
		{ key: 'trial_end', label: __('Trial end'), value: dates?.trial_end, hideEmpty: true },
		{ key: 'next_payment', label: __('Next payment'), value: dates?.next_payment },
		{ key: 'last_payment', label: __('Last order'), value: dates?.last_payment, hideEmpty: true },
		{ key: 'end', label: __('End'), value: dates?.end, empty: __('When cancelled') },
	].filter((entry) => entry.value || !entry.hideEmpty);
});

const statusItems = computed<DropdownItem[]>(() =>
	(row.value?.actions ?? []).filter((action) => action !== 'trash' && action !== 'untrash' && action !== 'delete').map((action) => ({ id: action, label: actionLabel(action, row.value ?? undefined), icon: ACTION_ICONS[action] })),
);

const actionItems = computed<DropdownItem[]>(() => {
	const actions = context.value?.order_actions ?? [];
	const canTrash = row.value?.actions.includes('trash');

	return [
		...actions.map((action) => ({ id: `action:${action.value}`, label: action.label, icon: 'bolt' })),
		...(actions.length ? [{ id: 'sep-actions', label: '', separator: true }] : []),
		{ id: 'classic', label: __('Open in classic screen'), icon: 'arrow-up-right', href: context.value?.classic_url ?? '' },
		// Its renewals, trial end and expiry are scheduled actions with the subscription's id in their arguments.
		{ id: 'scheduled', label: __('Scheduled actions'), icon: 'clock', href: `${woo.data.urls.status ?? ''}#/scheduled-actions?search=${id.value}` },
		...(canTrash ? [{ id: 'sep', label: '', separator: true }, { id: 'trash', label: __('Move to trash'), icon: 'trash', danger: true }] : []),
	];
});

async function changeStatus(action: string): Promise<void> {
	await statusActions.run(action as SubscriptionAction, [id.value], row.value ?? undefined);
}

/** Ask before an action that charges the customer or writes to them, saying how much and how. */
async function confirmOrderAction(action: { value: string; label: string }): Promise<boolean> {
	if (!actionNeedsConfirmation(action.value)) {
		return true;
	}

	const renewal = action.value === 'wcs_process_renewal';
	const manual = row.value?.manual ?? true;

	return confirm({
		title: `${action.label}?`,
		message: renewal
			? manual
				? __('A renewal order awaiting payment is created and the customer is asked to pay it.')
				: sprintf(__('The customer is charged %1$s now, %2$s.'), row.value?.recurring ?? '', row.value?.payment_method_title ?? '')
			: __('An e-mail is sent to the customer now.'),
		confirmLabel: action.label,
		danger: renewal && !manual,
	});
}

async function onAction(itemId: string): Promise<void> {
	if (itemId === 'trash') {
		if ((await statusActions.run('trash', [id.value], row.value ?? undefined)).length) {
			goBack('/');
		}

		return;
	}

	const action = (context.value?.order_actions ?? []).find((entry) => `action:${entry.value}` === itemId);

	if (!action || !(await confirmOrderAction(action))) {
		return;
	}

	const result = await subscriptionAction.mutateAsync(action.value);
	const created = result?.orders ?? [];
	const errors = (result?.messages ?? []).filter((message) => message.type === 'error');

	errors.forEach((message) => toasts.error(message.text));

	if (!errors.length || created.length) {
		// What changed comes first (the order made, by number); the plugin's own words, when it said any, under it.
		const said = (result?.messages ?? []).find((message) => message.type !== 'error')?.text;

		const made =
			created.length === 1
				? sprintf(__('Order #%s created'), created[0])
				: created.length
					? sprintf(__('Orders %s created'), created.map((orderId) => `#${orderId}`).join(', '))
					: '';

		toasts.success(made || said || action.label, {
			title: __('Subscription action applied'),
		});
	}
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
		<template v-if="subscriptionQuery.isPending.value && id > 0 && !subscriptionQuery.error.value">
			<Skeleton width="14rem" height="2rem" />
			<div class="fd:grid fd:gap-6 fd:@5xl:grid-cols-3">
				<div class="fd:flex fd:flex-col fd:gap-6 fd:@5xl:col-span-2"><Skeleton height="20rem" rounded="card" /><Skeleton height="12rem" rounded="card" /></div>
				<div class="fd:flex fd:flex-col fd:gap-6"><Skeleton height="14rem" rounded="card" /><Skeleton height="12rem" rounded="card" /></div>
			</div>
		</template>

		<template v-else-if="!subscription && subscriptionQuery.error.value && !isNotFound(subscriptionQuery.error.value)">
			<PageHeader :title="__('Subscription')" back @back="goBack('/')" />
			<Notice tone="error" :title="__('The subscription could not be loaded.')">
				{{ errorMessage(subscriptionQuery.error.value) }}
				<Button variant="outline" size="sm" icon="refresh-cw" class="fd:mt-3" @click="subscriptionQuery.refetch()">{{ __('Try again') }}</Button>
			</Notice>
		</template>

		<template v-else-if="!subscription">
			<PageHeader :title="__('Subscription not found')" back @back="goBack('/')" />
			<Card>
				<EmptyState icon="search" :title="__('Subscription not found')" :description="__('The subscription may have been deleted or you do not have permission to view it.')">
					<Button icon="arrow-left" variant="outline" to="/">{{ __('Back to subscriptions') }}</Button>
				</EmptyState>
			</Card>
		</template>

		<template v-else>
			<PageHeader :title="title" back @back="goBack('/')">
				<template #actions>
					<Badge :tone="subscriptionStatusTone(subscription.status)">{{ statusLabel(subscription.status) }}</Badge>
					<Dropdown :items="cards.items.value" :label="__('Visible cards')" sheet @select="cards.toggle">
						<template #trigger="{ toggle, attrs }">
							<IconButton icon="layout" :label="__('Visible cards')" variant="outline" v-bind="attrs" @click="toggle" />
						</template>
					</Dropdown>
					<Dropdown :items="actionItems" :label="__('Actions')" sheet @select="onAction">
						<template #trigger="{ toggle, attrs }">
							<Button variant="outline" icon-end="chevron-down" :loading="subscriptionAction.isLoading.value" v-bind="attrs" @click="toggle">{{ __('Actions') }}</Button>
						</template>
					</Dropdown>
					<Button variant="outline" icon="edit" :to="`/subscription/${id}/edit`">{{ __('Edit') }}</Button>
					<Dropdown v-if="statusItems.length" :items="statusItems" :label="__('Change status')" sheet @select="changeStatus">
						<template #trigger="{ toggle, attrs }">
							<Button icon-end="chevron-down" :loading="statusActions.busy.value" v-bind="attrs" @click="toggle">{{ __('Change status') }}</Button>
						</template>
					</Dropdown>
				</template>
			</PageHeader>

			<Notice v-if="site?.duplicate" tone="warning" :title="__('This site is a copy of the live store')">
				{{ __('WooCommerce Subscriptions renews every subscription manually here and sends no e-mails, so no customer is charged from this copy.') }}
			</Notice>

			<p class="fd:-mt-3 fd:flex fd:flex-wrap fd:items-center fd:gap-x-4 fd:gap-y-1 fd:text-theme-sm fd:text-ui-muted">
				<span v-if="row" class="fd:flex fd:items-center fd:gap-1.5"><Icon icon="refresh-cw" :size="16" />{{ row.recurring }}</span>
				<span v-if="row?.payment_method_title" class="fd:flex fd:items-center fd:gap-1.5"><Icon icon="credit-card" :size="16" />{{ row.payment_method_title }}</span>
				<span v-if="row?.dates.start" class="fd:flex fd:items-center fd:gap-1.5"><Icon icon="calendar" :size="16" />{{ sprintf(__('Since %s'), formatDate(row.dates.start)) }}</span>
			</p>

			<div class="fd:grid fd:gap-6 fd:@5xl:grid-cols-3">
				<div class="fd:flex fd:min-w-0 fd:flex-col fd:gap-6 fd:@5xl:col-span-2">
					<Card :title="__('Items')" flush>
						<ul class="fd:divide-y fd:divide-ui-border fd:border-t fd:border-ui-border" :aria-label="__('Items')">
							<li v-for="item in subscription.line_items" :key="item.id" class="fd:flex fd:flex-wrap fd:items-start fd:gap-3 fd:px-5 fd:py-4">
								<Thumb :src="item.image?.src" icon="package" />
								<div class="fd:min-w-0 fd:flex-1">
									<span class="fd:font-medium fd:text-ui-text">{{ htmlToText(item.name) }}</span>
									<p v-if="item.sku" class="fd:text-theme-xs fd:text-ui-muted">{{ __('SKU') }}: {{ item.sku }}</p>
									<ExtensionFragment :name="`item_${item.id}_before`" :html="fragments.slot(`item_${item.id}_before`)" class="fd:mt-1" />
									<ExtensionFragment :name="`item_${item.id}_after`" :html="fragments.slot(`item_${item.id}_after`)" class="fd:mt-1" />
									<p class="fd:mt-1 fd:text-theme-sm fd:text-ui-muted">{{ woo.price(item.price) }} × {{ item.quantity }}</p>
								</div>
								<span class="fd:whitespace-nowrap fd:text-right fd:font-medium fd:text-ui-text">{{ woo.price(item.total) }}</span>
							</li>
							<li v-for="fee in subscription.fee_lines" :key="`fee-${fee.id}`" class="fd:flex fd:items-center fd:justify-between fd:gap-3 fd:px-5 fd:py-3 fd:text-theme-sm">
								<span class="fd:text-ui-text">{{ htmlToText(fee.name) }}</span>
								<span class="fd:whitespace-nowrap fd:text-ui-text">{{ woo.price(fee.total) }}</span>
							</li>
						</ul>
						<dl class="fd:flex fd:flex-col fd:gap-2.5 fd:border-t fd:border-ui-border fd:px-5 fd:py-5 fd:text-theme-sm fd:@3xl:ms-auto fd:@3xl:w-full fd:@3xl:max-w-xs">
							<div v-if="Number(subscription.discount_total)" class="fd:flex fd:justify-between fd:gap-4 fd:text-ui-muted">
								<dt>{{ __('Coupons') }}</dt>
								<dd class="fd:text-ui-success"><bdi>-{{ woo.price(subscription.discount_total) }}</bdi></dd>
							</div>
							<div v-for="line in subscription.shipping_lines" :key="`ship-${line.id}`" class="fd:flex fd:justify-between fd:gap-4 fd:text-ui-muted">
								<dt class="fd:truncate">{{ sprintf(__('Shipping: %s'), htmlToText(line.method_title)) }}</dt>
								<dd class="fd:text-ui-text">{{ woo.price(line.total) }}</dd>
							</div>
							<div v-if="Number(subscription.total_tax)" class="fd:flex fd:justify-between fd:gap-4 fd:text-ui-muted">
								<dt>{{ __('Taxes') }}</dt>
								<dd class="fd:text-ui-text">{{ woo.price(subscription.total_tax) }}</dd>
							</div>
							<div class="fd:flex fd:justify-between fd:gap-4 fd:border-t fd:border-ui-border fd:pt-2.5 fd:text-theme-md fd:font-semibold fd:text-ui-text">
								<dt>{{ __('Recurring total') }}</dt>
								<dd>{{ row?.recurring || woo.price(subscription.total) }}</dd>
							</div>
						</dl>
						<!-- Table rows, which a description list cannot hold. -->
						<ExtensionFragment name="totals_after_total" :html="fragments.slot('totals_after_total')" class="fd:px-5 fd:pb-5 fd:@3xl:ms-auto fd:@3xl:w-full fd:@3xl:max-w-xs" />
					</Card>

					<Card v-if="cards.shows('related_orders')" :title="__('Related orders')" flush>
						<ul v-if="context?.related_orders.length" class="fd:divide-y fd:divide-ui-border fd:border-t fd:border-ui-border" :aria-label="__('Related orders')">
							<li v-for="order in context.related_orders" :key="order.id" class="fd:flex fd:flex-wrap fd:items-center fd:gap-x-4 fd:gap-y-1 fd:px-5 fd:py-3 fd:text-theme-sm">
								<a :href="orderUrl(order.id)" class="fd:inline-flex fd:min-h-8 fd:items-center fd:font-medium fd:text-ui-text fd:hover:text-ui-primary">#{{ order.number }}</a>
								<span class="fd:text-ui-muted">{{ RELATIONS[order.relation] ?? order.relation }}</span>
								<span class="fd:text-ui-muted">{{ formatDate(order.date) }}</span>
								<Badge class="fd:ms-auto">{{ order.status_label }}</Badge>
								<span class="fd:w-24 fd:text-right fd:font-medium fd:text-ui-text">{{ woo.price(order.total) }}</span>
							</li>
						</ul>
						<p v-else class="fd:border-t fd:border-ui-border fd:px-5 fd:py-4 fd:text-theme-sm fd:text-ui-muted">{{ contextQuery.isPending.value ? __('Loading…') : __('No orders yet.') }}</p>
					</Card>

					<Card v-if="fragments.slot('after_order_details') && cards.shows('more')" :title="__('More about this subscription')">
						<ExtensionFragment name="after_order_details" :html="fragments.slot('after_order_details')" />
					</Card>

					<Card v-if="subscription.customer_note && cards.shows('customer_note')" :title="__('Customer note')">
						<p class="fd:whitespace-pre-line fd:text-theme-sm fd:text-ui-text">{{ subscription.customer_note }}</p>
					</Card>

					<OrderNotes v-if="cards.shows('notes')" :order-id="subscription.id" resource="subscriptions" />
				</div>

				<div class="fd:flex fd:min-w-0 fd:flex-col fd:gap-6">
					<Card v-if="cards.shows('schedule')" :title="__('Schedule')">
						<dl class="fd:flex fd:flex-col fd:gap-3 fd:text-theme-sm">
							<div v-for="entry in schedule" :key="entry.key" class="fd:flex fd:justify-between fd:gap-4">
								<dt class="fd:text-ui-muted">{{ entry.label }}</dt>
								<dd class="fd:flex fd:flex-col fd:items-end fd:text-right fd:text-ui-text">
									{{ entry.value ? formatDate(entry.value, true) : (entry.empty ?? '—') }}
									<Badge v-if="entry.key === 'next_payment' && row?.overdue" tone="danger">{{ __('Overdue') }}</Badge>
								</dd>
							</div>
						</dl>
					</Card>

					<Card v-if="cards.shows('payment')" :title="__('Payment')">
						<dl class="fd:flex fd:flex-col fd:gap-3 fd:text-theme-sm">
							<div class="fd:flex fd:justify-between fd:gap-4">
								<dt class="fd:text-ui-muted">{{ __('Method') }}</dt>
								<dd class="fd:text-right fd:text-ui-text">{{ row?.payment_method_title || '—' }}</dd>
							</div>
							<div class="fd:flex fd:justify-between fd:gap-4">
								<dt class="fd:text-ui-muted">{{ __('Renewals') }}</dt>
								<dd class="fd:text-right fd:text-ui-text">{{ row?.manual ? __('Manual') : __('Automatic') }}</dd>
							</div>
							<div v-if="context" class="fd:flex fd:justify-between fd:gap-4">
								<dt class="fd:text-ui-muted">{{ __('Payments') }}</dt>
								<dd class="fd:text-right fd:text-ui-text">
									{{ context.payment.count.toLocaleString() }}
									<span v-if="context.payment.failed" class="fd:text-ui-danger">· {{ sprintf(_n('%d failed', '%d failed', context.payment.failed), context.payment.failed) }}</span>
								</dd>
							</div>
							<div v-if="context?.payment.suspensions" class="fd:flex fd:justify-between fd:gap-4">
								<dt class="fd:text-ui-muted">{{ __('Suspensions') }}</dt>
								<dd class="fd:text-right fd:text-ui-text">{{ context.payment.suspensions.toLocaleString() }}</dd>
							</div>
						</dl>
						<div v-if="context?.payment.retries.length" class="fd:mt-4 fd:border-t fd:border-ui-border fd:pt-4">
							<h4 class="fd:mb-2 fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ __('Payment retries') }}</h4>
							<ul class="fd:flex fd:flex-col fd:gap-1.5 fd:text-theme-sm">
								<li v-for="retry in context.payment.retries" :key="retry.id" class="fd:flex fd:justify-between fd:gap-4">
									<span class="fd:text-ui-muted">{{ formatDate(retry.date, true) }}</span>
									<Badge :tone="retry.status === 'complete' ? 'success' : retry.status === 'failed' ? 'danger' : 'neutral'">{{ retry.status }}</Badge>
								</li>
							</ul>
						</div>
					</Card>

					<Card v-if="cards.shows('customer')" :title="__('Customer')">
						<div class="fd:flex fd:items-center fd:gap-3">
							<Avatar :src="context?.customer.avatar || ''" :name="customerName" :size="48" />
							<div class="fd:min-w-0">
								<a v-if="context?.customer.profile_url" :href="context.customer.profile_url" class="fd:block fd:truncate fd:font-medium fd:text-ui-text fd:hover:text-ui-primary">{{ customerName }}</a>
								<p v-else class="fd:truncate fd:font-medium fd:text-ui-text">{{ customerName }}</p>
								<p v-if="subscription.billing?.email" class="fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ subscription.billing.email }}</p>
							</div>
						</div>
						<a v-if="row?.customer.id" :href="`${woo.data.urls.subscriptions ?? ''}#/?customer=${row.customer.id}&customer_name=${encodeURIComponent(customerName)}`" class="fd:mt-3 fd:inline-flex fd:min-h-8 fd:items-center fd:text-theme-sm fd:text-ui-primary fd:hover:underline">
							{{ __('Subscriptions of this customer') }}
						</a>
					</Card>

					<Card v-if="context?.recipient && cards.shows('recipient')" :title="__('Gift recipient')">
						<p class="fd:font-medium fd:text-ui-text">{{ context.recipient.name }}</p>
						<p class="fd:text-theme-xs fd:text-ui-muted">{{ context.recipient.email }}</p>
					</Card>

					<Card v-if="cards.shows('billing')" :title="__('Billing address')">
						<address v-if="addressLines(subscription.billing).length" class="fd:flex fd:flex-col fd:gap-0.5 fd:text-theme-sm fd:not-italic fd:text-ui-muted">
							<span v-for="(line, index) in addressLines(subscription.billing)" :key="index">{{ line }}</span>
						</address>
						<p v-else class="fd:text-theme-sm fd:text-ui-muted">{{ __('No billing address.') }}</p>
						<ExtensionFragment name="after_billing_address" :html="fragments.slot('after_billing_address')" class="fd:mt-3" />
					</Card>

					<Card v-if="cards.shows('shipping')" :title="__('Shipping address')">
						<address v-if="addressLines(subscription.shipping).length" class="fd:flex fd:flex-col fd:gap-0.5 fd:text-theme-sm fd:not-italic fd:text-ui-muted">
							<span v-for="(line, index) in addressLines(subscription.shipping)" :key="index">{{ line }}</span>
						</address>
						<p v-else class="fd:text-theme-sm fd:text-ui-muted">{{ __('No shipping address set.') }}</p>
						<ExtensionFragment name="after_shipping_address" :html="fragments.slot('after_shipping_address')" class="fd:mt-3" />
					</Card>
				</div>
			</div>
		</template>
	</div>
</template>
