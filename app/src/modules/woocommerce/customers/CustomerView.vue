<script setup lang="ts">
import { useQuery, useQueryCache } from '@pinia/colada';
import { computed, defineAsyncComponent, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import ActionBar from '@/ui/ActionBar.vue';
import Avatar from '@/ui/Avatar.vue';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Skeleton from '@/ui/Skeleton.vue';
import StatTile from '@/ui/StatTile.vue';
import Tabs from '@/ui/Tabs.vue';
import { customerLabel, customerLocation, customerPayload, type CustomerForm, type CustomerReportRow } from '@/shared/woo/customers';
import type { Address, Order } from '@/shared/woo/types';
import { useWooApi, withQuery } from '../api';
import AddressFields from '../orders/AddressFields.vue';
import { formatDate } from '../orders/orderFormat';
import { useGoBack } from '../shared/routeFilters';
import { useUnsavedChanges } from '../shared/useUnsavedChanges';
import { useWooStore } from '../store';
import { customerKeys } from './queries';

/**
 * A customer: what they bought and spent (from the customers report), their latest orders and
 * downloads, and — for a registered customer — their name, e-mail and addresses, edited here. A
 * guest has no account to edit; their details come from the report and their orders. `#/new`
 * creates a registered customer.
 */

interface Customer {
	id: number;
	email: string;
	first_name: string;
	last_name: string;
	username: string;
	date_created: string;
	avatar_url: string;
	billing: Address;
	shipping: Address;
}

interface Download {
	download_id: string;
	download_name: string;
	product_name: string;
	downloads_remaining: string;
	access_expires: string | null;
}

// Only fetched on a store with WooCommerce Subscriptions.
const SubscriptionsCard = defineAsyncComponent(() => import('../subscriptions/SubscriptionsCard.vue'));

const EMPTY_ADDRESS: Address = { first_name: '', last_name: '', company: '', address_1: '', address_2: '', city: '', state: '', postcode: '', country: '', phone: '' };

const woo = useWooStore();
const route = useRoute();
const router = useRouter();
const goBack = useGoBack();
const cache = useQueryCache();
const toasts = useToasts();
const { wc, analytics } = useWooApi();

const isNew = computed(() => route.path === '/new');
const userId = computed(() => (route.params.kind === 'user' ? Number(route.params.id) : 0));
const guestId = computed(() => (route.params.kind === 'guest' ? Number(route.params.id) : 0));

const customer = useQuery<Customer>({
	key: () => customerKeys.customer(userId.value),
	query: () => wc.request('GET', `customers/${userId.value}`),
	enabled: () => userId.value > 0,
});

const stats = useQuery<CustomerReportRow | null>({
	key: () => [...customerKeys.root, 'stats', route.params.kind as string, Number(route.params.id)],
	query: async () => {
		const filter = userId.value ? { users: userId.value } : { customers: guestId.value };
		const rows = await analytics.request<CustomerReportRow[]>('GET', withQuery('reports/customers', { ...filter, per_page: 1 }));

		return rows[0] ?? null;
	},
	enabled: () => !isNew.value,
});

const email = computed(() => customer.data.value?.email || stats.data.value?.email || '');

const orders = useQuery<Order[]>({
	key: () => [...customerKeys.root, 'orders', route.params.kind as string, Number(route.params.id)],
	query: () =>
		wc.request(
			'GET',
			withQuery('orders', userId.value ? { customer: userId.value, per_page: 10 } : { search: email.value, per_page: 10, _fields: 'id,number,status,total,currency,date_created' }),
		),
	enabled: () => !isNew.value && (userId.value > 0 || email.value !== ''),
});

const downloads = useQuery<Download[]>({
	key: () => [...customerKeys.root, 'downloads', userId.value],
	query: () => wc.request('GET', `customers/${userId.value}/downloads`),
	enabled: () => userId.value > 0,
});

/* The form ---------------------------------------------------------------------------------------- */

const form = ref<CustomerForm>({ email: '', first_name: '', last_name: '', username: '', billing: { ...EMPTY_ADDRESS, email: '' }, shipping: { ...EMPTY_ADDRESS } });
const start = ref('');
const saving = ref(false);
const errors = ref<{ email?: string }>({});
const addressTab = ref('billing');

watch(
	[() => customer.data.value, isNew],
	() => {
		const data = customer.data.value;

		if (isNew.value) {
			form.value = { email: '', first_name: '', last_name: '', username: '', billing: { ...EMPTY_ADDRESS, email: '' }, shipping: { ...EMPTY_ADDRESS } };
		} else if (data) {
			form.value = {
				email: data.email,
				first_name: data.first_name,
				last_name: data.last_name,
				username: data.username,
				billing: { ...EMPTY_ADDRESS, ...data.billing },
				shipping: { ...EMPTY_ADDRESS, ...data.shipping },
			};
		} else {
			return;
		}

		start.value = JSON.stringify(form.value);
	},
	{ immediate: true },
);

const editable = computed(() => isNew.value || userId.value > 0);
const dirty = computed(() => editable.value && start.value !== '' && JSON.stringify(form.value) !== start.value);

useUnsavedChanges(() => dirty.value, __('The changes made to this customer will be lost.'));

async function save(): Promise<void> {
	if (!/^\S+@\S+\.\S+$/.test(form.value.email.trim())) {
		errors.value = { email: __('Enter a valid e-mail address.') };
		return;
	}

	errors.value = {};
	saving.value = true;

	try {
		const payload = customerPayload(form.value, isNew.value);
		const saved = isNew.value ? await wc.request<Customer>('POST', 'customers', payload) : await wc.request<Customer>('PUT', `customers/${userId.value}`, payload);

		start.value = JSON.stringify(form.value);
		refreshQueries(cache, customerKeys.root);
		toasts.success(isNew.value ? __('Customer created') : __('Customer saved'));

		if (isNew.value) {
			await router.replace(`/user/${saved.id}`);
		}
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		saving.value = false;
	}
}

const title = computed(() => {
	if (isNew.value) {
		return __('New customer');
	}

	if (stats.data.value) {
		return customerLabel(stats.data.value);
	}

	const data = customer.data.value;

	return data ? `${data.first_name} ${data.last_name}`.trim() || data.email : __('Customer');
});

const ordersUrl = computed(() => `${woo.data.urls.orders ?? ''}#/?search=${encodeURIComponent(email.value)}`);
const orderUrl = (order: Order) => `${woo.data.urls.orders ?? ''}#/order/${order.id}`;
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
		<PageHeader :title="title" back @back="goBack('/')">
			<template v-if="userId" #actions>
				<Button variant="outline" icon="user" :href="`${woo.data.urls.user_edit}?user_id=${userId}`">{{ __('WordPress profile') }}</Button>
			</template>
		</PageHeader>

		<template v-if="!isNew">
			<Notice v-if="stats.error.value" tone="error">{{ errorMessage(stats.error.value) }}</Notice>
			<Skeleton v-else-if="stats.isPending.value" height="6rem" rounded="card" />
			<div v-else-if="stats.data.value" class="fd:flex fd:flex-wrap fd:items-center fd:gap-4">
				<Avatar :src="customer.data.value?.avatar_url" :name="title" :size="56" />
				<div class="fd:min-w-0 fd:flex-1">
					<p class="fd:flex fd:flex-wrap fd:items-center fd:gap-2 fd:text-theme-sm fd:text-ui-muted">
						<span>{{ stats.data.value.email }}</span>
						<Badge :tone="stats.data.value.user_id ? 'info' : 'neutral'">{{ stats.data.value.user_id ? __('Registered') : __('Guest') }}</Badge>
					</p>
					<p class="fd:text-theme-xs fd:text-ui-muted">{{ customerLocation(stats.data.value) }}</p>
				</div>
			</div>

			<div v-if="stats.data.value" class="fd:grid fd:grid-cols-2 fd:gap-4 fd:@3xl:grid-cols-4">
				<StatTile :label="__('Orders')" :value="Number(stats.data.value.orders_count).toLocaleString()" />
				<StatTile :label="__('Total spend')" :value="woo.price(stats.data.value.total_spend)" />
				<StatTile :label="__('Average order')" :value="woo.price(stats.data.value.avg_order_value)" />
				<StatTile :label="__('Last order')" :value="stats.data.value.date_last_order ? formatDate(stats.data.value.date_last_order) : '—'" />
			</div>
		</template>

		<form v-if="editable" class="fd:flex fd:flex-col fd:gap-6" novalidate @submit.prevent="save">
			<Card :title="__('Account')">
				<Skeleton v-if="userId && customer.isPending.value" height="8rem" />
				<div v-else class="fd:grid fd:gap-4 fd:@xl:grid-cols-2">
					<FormField :label="__('E-mail')" :error="errors.email" required><Input v-model="form.email" type="email" autocomplete="off" /></FormField>
					<FormField v-if="isNew" :label="__('Username')" :hint="__('Leave empty to make one from the e-mail.')"><Input v-model="form.username" autocomplete="off" /></FormField>
					<FormField :label="__('First name')"><Input v-model="form.first_name" autocomplete="off" /></FormField>
					<FormField :label="__('Last name')"><Input v-model="form.last_name" autocomplete="off" /></FormField>
				</div>
			</Card>

			<Card :title="__('Addresses')">
				<Tabs
					v-model="addressTab"
					:tabs="[
						{ value: 'billing', label: __('Billing') },
						{ value: 'shipping', label: __('Shipping') },
					]"
					:label="__('Address')"
				>
					<div class="fd:pt-4">
						<AddressFields v-if="addressTab === 'billing'" v-model="form.billing" type="billing" />
						<AddressFields v-else v-model="form.shipping" type="shipping" />
					</div>
				</Tabs>
			</Card>

			<Card>
				<ActionBar>
					<Button type="submit" :loading="saving" :disabled="!isNew && !dirty">{{ isNew ? __('Create customer') : __('Save changes') }}</Button>
				</ActionBar>
			</Card>
		</form>

		<template v-if="!isNew">
			<Card :title="__('Latest orders')">
				<template v-if="email" #actions>
					<Link :href="ordersUrl">{{ __('All orders') }}</Link>
				</template>
				<Skeleton v-if="orders.isPending.value" height="6rem" />
				<EmptyState v-else-if="!orders.data.value?.length" icon="cart" :title="__('No orders yet')" />
				<ul v-else class="fd:divide-y fd:divide-ui-border fd:text-theme-sm" :aria-label="__('Latest orders')">
					<li v-for="order in orders.data.value" :key="order.id" class="fd:flex fd:flex-wrap fd:items-center fd:gap-3 fd:py-2.5">
						<Link :href="orderUrl(order)" class="fd:font-medium">{{ `#${order.number}` }}</Link>
						<Badge :tone="'neutral'">{{ woo.orderStatus(order.status).label }}</Badge>
						<span class="fd:text-ui-muted">{{ formatDate(order.date_created) }}</span>
						<span class="fd:ms-auto fd:font-medium fd:tabular-nums">{{ woo.price(order.total) }}</span>
					</li>
				</ul>
			</Card>

			<SubscriptionsCard v-if="userId && woo.data.subscriptions" :customer-id="userId" />

			<Card v-if="userId" :title="__('Downloads')">
				<Skeleton v-if="downloads.isPending.value" height="4rem" />
				<p v-else-if="!downloads.data.value?.length" class="fd:text-theme-sm fd:text-ui-muted">{{ __('No downloads.') }}</p>
				<ul v-else class="fd:divide-y fd:divide-ui-border fd:text-theme-sm" :aria-label="__('Downloads')">
					<li v-for="download in downloads.data.value" :key="download.download_id" class="fd:flex fd:flex-wrap fd:gap-2 fd:py-2.5">
						<span class="fd:font-medium fd:text-ui-text">{{ htmlToText(download.product_name) }}</span>
						<span class="fd:text-ui-muted">{{ download.download_name }}</span>
						<span class="fd:ms-auto fd:text-ui-muted">{{ sprintf(__('Downloads left: %s'), download.downloads_remaining || __('Unlimited')) }}</span>
					</li>
				</ul>
			</Card>
		</template>
	</div>
</template>
