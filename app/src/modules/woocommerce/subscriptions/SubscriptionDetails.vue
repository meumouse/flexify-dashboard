<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useConfirm } from '@/composables/useConfirm';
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
import Icon from '@/ui/icons/Icon.vue';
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
import { useSubscription, useSubscriptionAction, useSubscriptionContext } from './queries';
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

const subscription = computed(() => subscriptionQuery.data.value ?? null);
const context = computed(() => contextQuery.data.value ?? null);
const row = computed(() => context.value?.row ?? null);
const site = woo.data.subscriptions?.site;

const statusLabels = new Map((woo.data.subscriptions?.statuses ?? []).map((status) => [status.value, status.label]));
const statusLabel = (status: string) => statusLabels.get(status) ?? status;
const title = computed(() => sprintf(__('Subscription #%s'), subscription.value?.number ?? String(id.value)));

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
	<div class="flex flex-col gap-6 @container">
		<template v-if="subscriptionQuery.isPending.value && id > 0 && !subscriptionQuery.error.value">
			<Skeleton width="14rem" height="2rem" />
			<div class="grid gap-6 @5xl:grid-cols-3">
				<div class="flex flex-col gap-6 @5xl:col-span-2"><Skeleton height="20rem" rounded="card" /><Skeleton height="12rem" rounded="card" /></div>
				<div class="flex flex-col gap-6"><Skeleton height="14rem" rounded="card" /><Skeleton height="12rem" rounded="card" /></div>
			</div>
		</template>

		<template v-else-if="!subscription && subscriptionQuery.error.value && !isNotFound(subscriptionQuery.error.value)">
			<PageHeader :title="__('Subscription')" back @back="goBack('/')" />
			<Notice tone="error" :title="__('The subscription could not be loaded.')">
				{{ errorMessage(subscriptionQuery.error.value) }}
				<Button variant="outline" size="sm" icon="refresh-cw" class="mt-3" @click="subscriptionQuery.refetch()">{{ __('Try again') }}</Button>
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

			<p class="-mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-theme-sm text-ui-muted">
				<span v-if="row" class="flex items-center gap-1.5"><Icon icon="refresh-cw" :size="16" />{{ row.recurring }}</span>
				<span v-if="row?.payment_method_title" class="flex items-center gap-1.5"><Icon icon="credit-card" :size="16" />{{ row.payment_method_title }}</span>
				<span v-if="row?.dates.start" class="flex items-center gap-1.5"><Icon icon="calendar" :size="16" />{{ sprintf(__('Since %s'), formatDate(row.dates.start)) }}</span>
			</p>

			<div class="grid gap-6 @5xl:grid-cols-3">
				<div class="flex min-w-0 flex-col gap-6 @5xl:col-span-2">
					<Card :title="__('Items')" flush>
						<ul class="divide-y divide-ui-border border-t border-ui-border" :aria-label="__('Items')">
							<li v-for="item in subscription.line_items" :key="item.id" class="flex flex-wrap items-start gap-3 px-5 py-4">
								<Thumb :src="item.image?.src" icon="package" />
								<div class="min-w-0 flex-1">
									<span class="font-medium text-ui-text">{{ htmlToText(item.name) }}</span>
									<p v-if="item.sku" class="text-theme-xs text-ui-muted">{{ __('SKU') }}: {{ item.sku }}</p>
									<p class="mt-1 text-theme-sm text-ui-muted">{{ woo.price(item.price) }} × {{ item.quantity }}</p>
								</div>
								<span class="whitespace-nowrap text-right font-medium text-ui-text">{{ woo.price(item.total) }}</span>
							</li>
							<li v-for="fee in subscription.fee_lines" :key="`fee-${fee.id}`" class="flex items-center justify-between gap-3 px-5 py-3 text-theme-sm">
								<span class="text-ui-text">{{ htmlToText(fee.name) }}</span>
								<span class="whitespace-nowrap text-ui-text">{{ woo.price(fee.total) }}</span>
							</li>
						</ul>
						<dl class="flex flex-col gap-2.5 border-t border-ui-border px-5 py-5 text-theme-sm @3xl:ms-auto @3xl:w-full @3xl:max-w-xs">
							<div v-if="Number(subscription.discount_total)" class="flex justify-between gap-4 text-ui-muted">
								<dt>{{ __('Coupons') }}</dt>
								<dd class="text-ui-success"><bdi>-{{ woo.price(subscription.discount_total) }}</bdi></dd>
							</div>
							<div v-for="line in subscription.shipping_lines" :key="`ship-${line.id}`" class="flex justify-between gap-4 text-ui-muted">
								<dt class="truncate">{{ sprintf(__('Shipping: %s'), htmlToText(line.method_title)) }}</dt>
								<dd class="text-ui-text">{{ woo.price(line.total) }}</dd>
							</div>
							<div v-if="Number(subscription.total_tax)" class="flex justify-between gap-4 text-ui-muted">
								<dt>{{ __('Taxes') }}</dt>
								<dd class="text-ui-text">{{ woo.price(subscription.total_tax) }}</dd>
							</div>
							<div class="flex justify-between gap-4 border-t border-ui-border pt-2.5 text-theme-md font-semibold text-ui-text">
								<dt>{{ __('Recurring total') }}</dt>
								<dd>{{ row?.recurring || woo.price(subscription.total) }}</dd>
							</div>
						</dl>
					</Card>

					<Card :title="__('Related orders')" flush>
						<ul v-if="context?.related_orders.length" class="divide-y divide-ui-border border-t border-ui-border" :aria-label="__('Related orders')">
							<li v-for="order in context.related_orders" :key="order.id" class="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-theme-sm">
								<a :href="orderUrl(order.id)" class="inline-flex min-h-8 items-center font-medium text-ui-text hover:text-ui-primary">#{{ order.number }}</a>
								<span class="text-ui-muted">{{ RELATIONS[order.relation] ?? order.relation }}</span>
								<span class="text-ui-muted">{{ formatDate(order.date) }}</span>
								<Badge class="ms-auto">{{ order.status_label }}</Badge>
								<span class="w-24 text-right font-medium text-ui-text">{{ woo.price(order.total) }}</span>
							</li>
						</ul>
						<p v-else class="border-t border-ui-border px-5 py-4 text-theme-sm text-ui-muted">{{ contextQuery.isPending.value ? __('Loading…') : __('No orders yet.') }}</p>
					</Card>

					<Card v-if="subscription.customer_note" :title="__('Customer note')">
						<p class="whitespace-pre-line text-theme-sm text-ui-text">{{ subscription.customer_note }}</p>
					</Card>

					<OrderNotes :order-id="subscription.id" resource="subscriptions" />
				</div>

				<div class="flex min-w-0 flex-col gap-6">
					<Card :title="__('Schedule')">
						<dl class="flex flex-col gap-3 text-theme-sm">
							<div v-for="entry in schedule" :key="entry.key" class="flex justify-between gap-4">
								<dt class="text-ui-muted">{{ entry.label }}</dt>
								<dd class="flex flex-col items-end text-right text-ui-text">
									{{ entry.value ? formatDate(entry.value, true) : (entry.empty ?? '—') }}
									<Badge v-if="entry.key === 'next_payment' && row?.overdue" tone="danger">{{ __('Overdue') }}</Badge>
								</dd>
							</div>
						</dl>
					</Card>

					<Card :title="__('Payment')">
						<dl class="flex flex-col gap-3 text-theme-sm">
							<div class="flex justify-between gap-4">
								<dt class="text-ui-muted">{{ __('Method') }}</dt>
								<dd class="text-right text-ui-text">{{ row?.payment_method_title || '—' }}</dd>
							</div>
							<div class="flex justify-between gap-4">
								<dt class="text-ui-muted">{{ __('Renewals') }}</dt>
								<dd class="text-right text-ui-text">{{ row?.manual ? __('Manual') : __('Automatic') }}</dd>
							</div>
							<div v-if="context" class="flex justify-between gap-4">
								<dt class="text-ui-muted">{{ __('Payments') }}</dt>
								<dd class="text-right text-ui-text">
									{{ context.payment.count.toLocaleString() }}
									<span v-if="context.payment.failed" class="text-ui-danger">· {{ sprintf(_n('%d failed', '%d failed', context.payment.failed), context.payment.failed) }}</span>
								</dd>
							</div>
							<div v-if="context?.payment.suspensions" class="flex justify-between gap-4">
								<dt class="text-ui-muted">{{ __('Suspensions') }}</dt>
								<dd class="text-right text-ui-text">{{ context.payment.suspensions.toLocaleString() }}</dd>
							</div>
						</dl>
						<div v-if="context?.payment.retries.length" class="mt-4 border-t border-ui-border pt-4">
							<h4 class="mb-2 text-theme-sm font-semibold text-ui-text">{{ __('Payment retries') }}</h4>
							<ul class="flex flex-col gap-1.5 text-theme-sm">
								<li v-for="retry in context.payment.retries" :key="retry.id" class="flex justify-between gap-4">
									<span class="text-ui-muted">{{ formatDate(retry.date, true) }}</span>
									<Badge :tone="retry.status === 'complete' ? 'success' : retry.status === 'failed' ? 'danger' : 'neutral'">{{ retry.status }}</Badge>
								</li>
							</ul>
						</div>
					</Card>

					<Card :title="__('Customer')">
						<div class="flex items-center gap-3">
							<Avatar :src="context?.customer.avatar || ''" :name="customerName" :size="48" />
							<div class="min-w-0">
								<a v-if="context?.customer.profile_url" :href="context.customer.profile_url" class="block truncate font-medium text-ui-text hover:text-ui-primary">{{ customerName }}</a>
								<p v-else class="truncate font-medium text-ui-text">{{ customerName }}</p>
								<p v-if="subscription.billing?.email" class="truncate text-theme-xs text-ui-muted">{{ subscription.billing.email }}</p>
							</div>
						</div>
						<a v-if="row?.customer.id" :href="`${woo.data.urls.subscriptions ?? ''}#/?customer=${row.customer.id}&customer_name=${encodeURIComponent(customerName)}`" class="mt-3 inline-flex min-h-8 items-center text-theme-sm text-ui-primary hover:underline">
							{{ __('Subscriptions of this customer') }}
						</a>
					</Card>

					<Card v-if="context?.recipient" :title="__('Gift recipient')">
						<p class="font-medium text-ui-text">{{ context.recipient.name }}</p>
						<p class="text-theme-xs text-ui-muted">{{ context.recipient.email }}</p>
					</Card>

					<Card :title="__('Billing address')">
						<address v-if="addressLines(subscription.billing).length" class="flex flex-col gap-0.5 text-theme-sm not-italic text-ui-muted">
							<span v-for="(line, index) in addressLines(subscription.billing)" :key="index">{{ line }}</span>
						</address>
						<p v-else class="text-theme-sm text-ui-muted">{{ __('No billing address.') }}</p>
					</Card>

					<Card :title="__('Shipping address')">
						<address v-if="addressLines(subscription.shipping).length" class="flex flex-col gap-0.5 text-theme-sm not-italic text-ui-muted">
							<span v-for="(line, index) in addressLines(subscription.shipping)" :key="index">{{ line }}</span>
						</address>
						<p v-else class="text-theme-sm text-ui-muted">{{ __('No shipping address set.') }}</p>
					</Card>
				</div>
			</div>
		</template>
	</div>
</template>
