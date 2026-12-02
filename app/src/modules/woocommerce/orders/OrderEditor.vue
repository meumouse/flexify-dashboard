<script setup lang="ts">
import { useQueryCache } from '@pinia/colada';
import { computed, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import Avatar from '@/ui/Avatar.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import Icon from '@/ui/icons/Icon.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Spinner from '@/ui/Spinner.vue';
import Switch from '@/ui/Switch.vue';
import Textarea from '@/ui/Textarea.vue';
import type { Address, Order, Product, Variation } from '@/shared/woo/types';
import SearchField from '../components/SearchField.vue';
import Thumb from '../components/Thumb.vue';
import { useWooApi, withQuery } from '../api';
import { orderKeys } from '../queries';
import { useGoBack } from '../shared/routeFilters';
import { useUnsavedChanges } from '../shared/useUnsavedChanges';
import { useWooStore } from '../store';
import AddressFields from './AddressFields.vue';
import { customerName, emptyAddress, orderTitle } from './orderFormat';
import {
	addItem,
	linesFromOrder,
	nextLineKey,
	orderEstimate,
	orderLinesPayload,
	removeLine,
	type CouponLine,
	type FeeLine,
	type ItemLine,
	type ShippingLine,
} from './orderLines';
import { useOrderHelpers } from './useOrderHelpers';
import { refreshQueries } from '@/core/queries';

/** Create an order by hand (`#/new`), or change the items of an order that was not paid yet (`#/order/<id>/edit`). */

const EDITABLE_STATUSES = ['pending', 'on-hold', 'checkout-draft', 'draft', 'auto-draft'];

interface Customer {
	id: number;
	first_name: string;
	last_name: string;
	email: string;
	avatar_url?: string;
	billing?: Partial<Address>;
	shipping?: Partial<Address>;
}

const woo = useWooStore();
const { wc } = useWooApi();
const route = useRoute();
const router = useRouter();
const goBack = useGoBack();
const toasts = useToasts();
const cache = useQueryCache();
const { price: orderPrice } = useOrderHelpers();

const id = computed(() => Number(route.params.id) || 0);
const isNew = computed(() => !id.value);
const loading = ref(false);
const saving = ref(false);
const dirty = ref(false);
const order = ref<Order | null>(null);
const items = ref<ItemLine[]>([]);
const shipping = ref<ShippingLine[]>([]);
const fees = ref<FeeLine[]>([]);
const coupons = ref<CouponLine[]>([]);
const couponInput = ref('');
const form = reactive({
	status: 'pending',
	customer_id: 0,
	payment_method: '',
	set_paid: false,
	customer_note: '',
	billing: emptyAddress(),
	shipping: emptyAddress(),
	ship_to_billing: true,
});
const customer = ref<Customer | null>(null);

useUnsavedChanges(() => dirty.value && !saving.value, __('Your changes to this order have not been saved.'));

watch(
	id,
	async (orderId) => {
		dirty.value = false;

		if (!orderId) {
			return;
		}

		loading.value = true;

		try {
			const data = await wc.request<Order>('GET', `orders/${orderId}`);
			const lines = linesFromOrder(data, woo.localize);

			order.value = data;
			items.value = lines.items;
			shipping.value = lines.shipping;
			fees.value = lines.fees;
			coupons.value = lines.coupons;
			Object.assign(form, { status: data.status, customer_id: data.customer_id, payment_method: data.payment_method || '', customer_note: data.customer_note || '' });
		} catch (error) {
			toasts.error(errorMessage(error));
		} finally {
			loading.value = false;
		}
	},
	{ immediate: true },
);

/** Every edit goes through here, so the screen knows there is something to lose. */
function touch(): void {
	dirty.value = true;
}

/* Products ------------------------------------------------------------- */

const productSearch = ref('');
const productResults = ref<Product[]>([]);
const productLoading = ref(false);
const variationPicker = reactive({ product: null as Product | null, variations: [] as Variation[], loading: false });
let productRequest = 0;

watch(productSearch, async (value) => {
	const term = value.trim();
	const current = ++productRequest;

	Object.assign(variationPicker, { product: null, variations: [], loading: false });

	if (term.length < 2) {
		productResults.value = [];
		return;
	}

	productLoading.value = true;

	const found = await wc
		.request<Product[]>('GET', withQuery('products', { search: term, per_page: 8, status: 'publish', _fields: 'id,name,type,price,sku,images,stock_status,stock_quantity,manage_stock' }))
		.catch(() => []);

	if (current === productRequest) {
		productResults.value = found.filter((product) => ['simple', 'variable'].includes(product.type) || product.price);
		productLoading.value = false;
	}
});

function add(product: Product, variation: Variation | null = null): void {
	items.value = addItem(items.value, product, variation);
	touch();
	productSearch.value = '';
}

async function pickProduct(product: Product): Promise<void> {
	if (product.type !== 'variable') {
		add(product);
		return;
	}

	Object.assign(variationPicker, { product, variations: [], loading: true });

	const variations = await wc
		.request<Variation[]>('GET', withQuery(`products/${product.id}/variations`, { per_page: 100, _fields: 'id,attributes,price,sku,stock_status,image,status' }))
		.catch(() => []);

	Object.assign(variationPicker, { variations: variations.filter((variation) => variation.status !== 'private'), loading: false });
}

/* Customers ------------------------------------------------------------ */

const customerSearch = ref('');
const customerResults = ref<Customer[]>([]);
const customerLoading = ref(false);
let customerRequest = 0;

const customerLabel = (value: Customer): string => [value.first_name, value.last_name].filter(Boolean).join(' ') || value.email;

watch(customerSearch, async (value) => {
	const term = value.trim();
	const current = ++customerRequest;

	if (term.length < 2) {
		customerResults.value = [];
		return;
	}

	customerLoading.value = true;

	const found = await wc
		.request<Customer[]>('GET', withQuery('customers', { search: term, per_page: 6, role: 'all', _fields: 'id,first_name,last_name,email,avatar_url,billing,shipping' }))
		.catch(() => []);

	if (current === customerRequest) {
		customerResults.value = found;
		customerLoading.value = false;
	}
});

function selectCustomer(picked: Customer): void {
	customer.value = picked;
	Object.assign(form, {
		customer_id: picked.id,
		billing: { ...emptyAddress(), ...picked.billing, email: picked.billing?.email || picked.email },
		shipping: { ...emptyAddress(), ...picked.shipping },
		ship_to_billing: !picked.shipping?.address_1,
	});
	touch();
	customerSearch.value = '';
}

function clearCustomer(): void {
	customer.value = null;
	form.customer_id = 0;
	touch();
}

/* Lines ---------------------------------------------------------------- */

const visibleItems = computed(() => items.value.filter((line) => !line.removed));
const visibleShipping = computed(() => shipping.value.filter((line) => !line.removed));
const visibleFees = computed(() => fees.value.filter((line) => !line.removed));
const visibleCoupons = computed(() => coupons.value.filter((coupon) => !coupon.removed));
const estimate = computed(() => orderEstimate(items.value, shipping.value, fees.value, woo.toDecimal));
const money = (value: number | string): string => (order.value ? orderPrice(value, order.value) : woo.price(value));
const isEditable = computed(() => isNew.value || EDITABLE_STATUSES.includes(order.value?.status ?? ''));

function setQuantity(line: ItemLine, value: string | number): void {
	items.value = items.value.map((item) => (item.key === line.key ? { ...item, quantity: Number(value) || 1 } : item));
	touch();
}

function patchShipping(line: ShippingLine, changes: Partial<ShippingLine>): void {
	shipping.value = shipping.value.map((item) => (item.key === line.key ? { ...item, ...changes } : item));
	touch();
}

function patchFee(line: FeeLine, changes: Partial<FeeLine>): void {
	fees.value = fees.value.map((item) => (item.key === line.key ? { ...item, ...changes } : item));
	touch();
}

function addShipping(): void {
	const method = woo.data.shipping_methods[0];

	shipping.value = [...shipping.value, { key: nextLineKey(), method_id: method?.value || 'other', method_title: method?.label || __('Shipping'), total: '', removed: false }];
	touch();
}

function addFee(): void {
	fees.value = [...fees.value, { key: nextLineKey(), name: '', total: '', removed: false }];
	touch();
}

function addCoupon(): void {
	const code = couponInput.value.trim().toLowerCase();

	if (!code || visibleCoupons.value.some((coupon) => coupon.code.toLowerCase() === code)) {
		return;
	}

	coupons.value = [...coupons.value, { key: nextLineKey(), code, removed: false }];
	couponInput.value = '';
	touch();
}

/* Save ------------------------------------------------------------------ */

async function save(): Promise<void> {
	if (!visibleItems.value.length) {
		toasts.error(__('Add at least one product to the order.'));
		return;
	}

	if (visibleFees.value.some((line) => !line.name.trim())) {
		toasts.error(__('Give every fee a name.'));
		return;
	}

	const data: Record<string, unknown> = orderLinesPayload(
		{ order: order.value, items: items.value, shipping: shipping.value, fees: fees.value, coupons: coupons.value },
		{ decimals: woo.currency.decimals ?? 2, toDecimal: woo.toDecimal },
	);

	if (isNew.value) {
		const gateway = woo.data.payment_gateways.find((item) => item.value === form.payment_method);

		Object.assign(data, {
			status: form.status,
			customer_id: form.customer_id || 0,
			billing: form.billing,
			shipping: form.ship_to_billing ? Object.fromEntries(Object.entries(form.billing).filter(([key]) => key !== 'email')) : form.shipping,
			payment_method: form.payment_method,
			payment_method_title: gateway?.label || '',
			set_paid: form.set_paid,
			customer_note: form.customer_note,
		});
	}

	saving.value = true;

	try {
		const saved = isNew.value ? await wc.request<Order>('POST', 'orders', data) : await wc.request<Order>('PUT', `orders/${id.value}`, data);

		dirty.value = false;
		toasts.success(isNew.value ? sprintf(__('Order #%s created'), saved.number) : __('Order items updated'));
		refreshQueries(cache, orderKeys.ordersRoot);
		refreshQueries(cache, orderKeys.order(saved.id));
		await router.replace(`/order/${saved.id}`);
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		saving.value = false;
	}
}

const shippingMethodOptions = computed(() => [{ value: 'other', label: __('Other') }, ...woo.data.shipping_methods]);
const paymentOptions = computed(() => [{ value: '', label: __('No payment method') }, ...woo.data.payment_gateways]);
const statusOptions = computed(() => woo.data.order_statuses.filter((status) => !['checkout-draft', 'refunded'].includes(status.value)));
const cancelTo = computed(() => (isNew.value ? '/' : `/order/${id.value}`));
</script>

<template>
	<div class="flex flex-col gap-6 @container">
		<template v-if="loading">
			<Skeleton width="18rem" height="2rem" />
			<Skeleton height="24rem" rounded="card" />
		</template>

		<template v-else>
			<PageHeader
				:title="isNew ? __('Add order') : sprintf(__('Edit items of %s'), orderTitle(order))"
				:description="isNew ? __('Create an order manually, e.g. for phone or in-store sales.') : customerName(order)"
				back
				@back="goBack(cancelTo)"
			>
				<template #actions>
					<Button variant="outline" :to="cancelTo">{{ __('Cancel') }}</Button>
					<Button icon="check" :loading="saving" :disabled="!isEditable" @click="save">{{ isNew ? __('Create order') : __('Save items') }}</Button>
				</template>
			</PageHeader>

			<Notice v-if="!isEditable" tone="warning" :title="__('This order can no longer be edited')">
				{{ __('Only pending or on-hold orders can have their items changed. Change the status first.') }}
			</Notice>

			<div class="grid gap-6 @5xl:grid-cols-3">
				<div class="flex min-w-0 flex-col gap-6 @5xl:col-span-2">
					<Card :title="__('Items')">
						<SearchField v-model="productSearch" :label="__('Search products by name or SKU to add')" :delay="300" :disabled="!isEditable" />
						<div v-if="productSearch.trim().length >= 2" class="mt-2 rounded-xl border border-ui-border p-1">
							<div v-if="productLoading || variationPicker.loading" class="flex justify-center py-6"><Spinner /></div>
							<template v-else-if="variationPicker.product">
								<button type="button" class="mb-1 flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-theme-sm text-ui-muted hover:bg-ui-surface-muted" @click="variationPicker.product = null">
									<Icon icon="arrow-left" :size="16" />
									{{ htmlToText(variationPicker.product.name) }}
								</button>
								<p v-if="!variationPicker.variations.length" class="px-3 py-4 text-center text-theme-sm text-ui-muted">{{ __('This product has no variations.') }}</p>
								<ul v-else :aria-label="__('Variations')">
									<li v-for="variation in variationPicker.variations" :key="variation.id">
										<button
											type="button"
											class="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-ui-surface-muted disabled:opacity-50"
											:disabled="variation.stock_status === 'outofstock'"
											@click="add(variationPicker.product!, variation)"
										>
											<span class="text-theme-sm text-ui-text">{{ variation.attributes.map((attribute) => attribute.option).join(', ') || sprintf(__('Variation #%s'), variation.id) }}</span>
											<span class="whitespace-nowrap text-theme-sm text-ui-muted">{{ variation.stock_status === 'outofstock' ? __('Out of stock') : woo.price(variation.price) }}</span>
										</button>
									</li>
								</ul>
							</template>
							<p v-else-if="!productResults.length" class="px-3 py-4 text-center text-theme-sm text-ui-muted">{{ __('No products found.') }}</p>
							<ul v-else :aria-label="__('Search results')">
								<li v-for="product in productResults" :key="product.id">
									<button type="button" class="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-ui-surface-muted" @click="pickProduct(product)">
										<Thumb :src="product.images?.[0]?.src" icon="package" size="size-9" />
										<span class="min-w-0 flex-1">
											<span class="block truncate text-theme-sm font-medium text-ui-text">{{ htmlToText(product.name) }}</span>
											<span class="block truncate text-theme-xs text-ui-muted">{{ product.sku || '—' }}<template v-if="product.stock_status === 'outofstock'"> · {{ __('Out of stock') }}</template></span>
										</span>
										<span class="whitespace-nowrap text-theme-sm text-ui-muted">{{ product.type === 'variable' ? `${__('Choose variation')} ›` : woo.price(product.price) }}</span>
									</button>
								</li>
							</ul>
						</div>

						<EmptyState v-if="!visibleItems.length" icon="shopping-bag" :title="__('No items yet')" :description="__('Search for products above to add them to the order.')" />
						<ul v-else class="mt-4 divide-y divide-ui-border rounded-xl border border-ui-border" :aria-label="__('Order items')">
							<li v-for="line in visibleItems" :key="line.key" class="flex flex-wrap items-center gap-3 px-3 py-3 @xl:flex-nowrap">
								<Thumb :src="line.image" icon="package" size="size-11" />
								<span class="min-w-0 flex-1">
									<span class="block truncate text-theme-sm font-medium text-ui-text">{{ line.name }}</span>
									<span class="block text-theme-xs text-ui-muted">{{ money(line.price) }}<template v-if="line.sku"> · {{ line.sku }}</template></span>
								</span>
								<div class="w-20">
									<Input :model-value="String(line.quantity)" type="number" min="1" step="1" :disabled="!isEditable" :aria-label="__('Quantity')" @update:model-value="setQuantity(line, $event)" />
								</div>
								<span class="w-24 whitespace-nowrap text-right text-theme-sm font-medium text-ui-text">{{ money((Number(line.price) || 0) * (Number(line.quantity) || 0)) }}</span>
								<IconButton icon="trash" :label="sprintf(__('Remove %s'), line.name)" :disabled="!isEditable" @click="(items = removeLine(items, line)), touch()" />
							</li>
						</ul>
					</Card>

					<Card :title="__('Shipping and fees')">
						<div class="flex flex-col gap-4">
							<div v-for="line in visibleShipping" :key="line.key" class="grid items-end gap-3 @xl:grid-cols-[1fr_1fr_9rem_auto]">
								<FormField :label="__('Shipping method')">
									<Select
										:model-value="line.method_id"
										:options="shippingMethodOptions"
										:disabled="!isEditable"
										@update:model-value="patchShipping(line, { method_id: $event, method_title: woo.data.shipping_methods.find((item) => item.value === $event)?.label ?? line.method_title })"
									/>
								</FormField>
								<FormField :label="__('Name shown to customer')"><Input :model-value="line.method_title" :disabled="!isEditable" @update:model-value="patchShipping(line, { method_title: String($event) })" /></FormField>
								<FormField :label="sprintf(__('Cost (%s)'), woo.currency.symbol)"><Input :model-value="line.total" inputmode="decimal" :disabled="!isEditable" @update:model-value="patchShipping(line, { total: String($event) })" /></FormField>
								<IconButton icon="trash" :label="__('Remove shipping')" :disabled="!isEditable" @click="(shipping = removeLine(shipping, line)), touch()" />
							</div>
							<div v-for="line in visibleFees" :key="line.key" class="grid items-end gap-3 @xl:grid-cols-[2fr_9rem_auto]">
								<FormField :label="__('Fee name')"><Input :model-value="line.name" :disabled="!isEditable" @update:model-value="patchFee(line, { name: String($event) })" /></FormField>
								<FormField :label="sprintf(__('Amount (%s)'), woo.currency.symbol)" :hint="__('Use a negative value for a discount.')">
									<Input :model-value="line.total" inputmode="decimal" :disabled="!isEditable" @update:model-value="patchFee(line, { total: String($event) })" />
								</FormField>
								<IconButton icon="trash" :label="__('Remove fee')" :disabled="!isEditable" @click="(fees = removeLine(fees, line)), touch()" />
							</div>
							<div class="flex flex-wrap gap-2">
								<Button variant="outline" icon="truck" :disabled="!isEditable" @click="addShipping">{{ __('Add shipping') }}</Button>
								<Button variant="outline" icon="plus" :disabled="!isEditable" @click="addFee">{{ __('Add fee') }}</Button>
							</div>
						</div>
					</Card>

					<template v-if="isNew">
						<Card :title="__('Billing address')">
							<AddressFields v-model="form.billing" type="billing" @update:model-value="touch" />
						</Card>
						<Card :title="__('Shipping address')">
							<FormField :label="__('Same as billing address')" inline><Switch v-model="form.ship_to_billing" @update:model-value="touch" /></FormField>
							<div v-if="!form.ship_to_billing" class="mt-5"><AddressFields v-model="form.shipping" type="shipping" @update:model-value="touch" /></div>
						</Card>
					</template>
				</div>

				<div class="flex min-w-0 flex-col gap-6">
					<Card v-if="isNew" :title="__('Customer')">
						<div v-if="customer" class="flex items-center gap-3">
							<Avatar :src="customer.avatar_url || ''" :name="customerLabel(customer)" />
							<div class="min-w-0 flex-1">
								<p class="truncate font-medium text-ui-text">{{ customerLabel(customer) }}</p>
								<p class="truncate text-theme-xs text-ui-muted">{{ customer.email }}</p>
							</div>
							<IconButton icon="x" :label="__('Remove customer')" @click="clearCustomer" />
						</div>
						<template v-else>
							<SearchField v-model="customerSearch" :label="__('Search customers by name or email')" :delay="300" />
							<p class="mt-2 text-theme-xs text-ui-muted">{{ __('Leave empty to create a guest order.') }}</p>
							<div v-if="customerSearch.trim().length >= 2" class="mt-2 rounded-xl border border-ui-border p-1">
								<div v-if="customerLoading" class="flex justify-center py-4"><Spinner /></div>
								<p v-else-if="!customerResults.length" class="px-3 py-3 text-center text-theme-sm text-ui-muted">{{ __('No customers found.') }}</p>
								<ul v-else :aria-label="__('Customers')">
									<li v-for="result in customerResults" :key="result.id">
										<button type="button" class="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-ui-surface-muted" @click="selectCustomer(result)">
											<Avatar :src="result.avatar_url || ''" :name="customerLabel(result)" :size="32" />
											<span class="min-w-0">
												<span class="block truncate text-theme-sm font-medium text-ui-text">{{ customerLabel(result) }}</span>
												<span class="block truncate text-theme-xs text-ui-muted">{{ result.email }}</span>
											</span>
										</button>
									</li>
								</ul>
							</div>
						</template>
					</Card>

					<Card v-if="isNew" :title="__('Order')">
						<div class="flex flex-col gap-4">
							<FormField :label="__('Status')"><Select v-model="form.status" :options="statusOptions" @update:model-value="touch" /></FormField>
							<FormField :label="__('Payment method')"><Select v-model="form.payment_method" :options="paymentOptions" @update:model-value="touch" /></FormField>
							<Checkbox v-model="form.set_paid" :label="__('Mark as paid')" :description="__('Sets the payment date and moves the order to processing or completed.')" @update:model-value="touch" />
							<FormField :label="__('Customer note')"><Textarea v-model="form.customer_note" :rows="3" @update:model-value="touch" /></FormField>
						</div>
					</Card>

					<Card :title="__('Coupons')">
						<form class="flex gap-2" @submit.prevent="addCoupon">
							<div class="min-w-0 flex-1"><Input v-model="couponInput" :placeholder="__('Coupon code')" :aria-label="__('Coupon code')" :disabled="!isEditable" /></div>
							<Button type="submit" variant="outline" :disabled="!isEditable">{{ __('Apply') }}</Button>
						</form>
						<ul v-if="visibleCoupons.length" class="mt-3 flex flex-wrap gap-2">
							<li v-for="coupon in visibleCoupons" :key="coupon.key" class="inline-flex items-center gap-1 rounded-full bg-ui-surface-muted py-1 ps-3 pe-1 font-mono text-theme-xs uppercase text-ui-text">
								{{ coupon.code }}
								<button
									type="button"
									class="inline-flex size-8 items-center justify-center rounded-full text-ui-muted hover:text-ui-danger disabled:opacity-50"
									:aria-label="sprintf(__('Remove coupon %s'), coupon.code)"
									:disabled="!isEditable"
									@click="(coupons = removeLine(coupons, coupon)), touch()"
								>
									<Icon icon="x" :size="16" />
								</button>
							</li>
						</ul>
					</Card>

					<Card :title="__('Summary')">
						<dl class="flex flex-col gap-2.5 text-theme-sm">
							<div class="flex justify-between gap-4 text-ui-muted"><dt>{{ __('Items subtotal') }}</dt><dd class="text-ui-text">{{ money(estimate.subtotal) }}</dd></div>
							<div class="flex justify-between gap-4 text-ui-muted"><dt>{{ __('Shipping') }}</dt><dd class="text-ui-text">{{ money(estimate.shipping) }}</dd></div>
							<div v-if="estimate.fees" class="flex justify-between gap-4 text-ui-muted"><dt>{{ __('Fees') }}</dt><dd class="text-ui-text">{{ money(estimate.fees) }}</dd></div>
							<div class="flex justify-between gap-4 border-t border-ui-border pt-2.5 text-theme-md font-semibold text-ui-text"><dt>{{ __('Estimated total') }}</dt><dd>{{ money(estimate.total) }}</dd></div>
						</dl>
						<p class="mt-3 text-theme-xs text-ui-muted">{{ __('Coupons and taxes are applied by WooCommerce when the order is saved.') }}</p>
					</Card>
				</div>
			</div>
		</template>
	</div>
</template>
