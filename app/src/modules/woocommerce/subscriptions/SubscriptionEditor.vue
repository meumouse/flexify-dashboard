<script setup lang="ts">
import { useQueryCache } from '@pinia/colada';
import { computed, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import Avatar from '@/ui/Avatar.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import DatePicker from '@/ui/DatePicker.vue';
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
import type { Address, Product, Variation } from '@/shared/woo/types';
import { scheduleErrors, toLocalInput, toSubscriptionDate, type ScheduleDate, type Subscription, type SubscriptionContext } from '@/shared/woo/subscriptions';
import SearchField from '../components/SearchField.vue';
import Thumb from '../components/Thumb.vue';
import { useWooApi, withQuery } from '../api';
import AddressFields from '../orders/AddressFields.vue';
import { emptyAddress } from '../orders/orderFormat';
import { addItem, linesFromOrder, orderLinesPayload, removeLine, type CouponLine, type FeeLine, type ItemLine, type ShippingLine } from '../orders/orderLines';
import { useGoBack } from '../shared/routeFilters';
import { useUnsavedChanges } from '../shared/useUnsavedChanges';
import { useWooStore } from '../store';
import { subscriptionKeys } from './queries';

/**
 * Create a subscription by hand (`#/new`), or change one (`#/subscription/<id>/edit`): its schedule,
 * items, customer, addresses, payment method and note.
 *
 * The schedule and the payment method go through the panel's routes, which apply the plugin's rules
 * (only the dates it lets change, an hour ahead; only a method the gateway allows); the rest goes
 * through `wc/v3/subscriptions`, which recalculates the totals when the items change.
 */

interface Customer {
	id: number;
	first_name: string;
	last_name: string;
	email: string;
	avatar_url?: string;
	billing?: Partial<Address>;
	shipping?: Partial<Address>;
}

const DATE_KEYS: ScheduleDate[] = ['start', 'trial_end', 'next_payment', 'end'];

const woo = useWooStore();
const { wc, fd } = useWooApi();
const route = useRoute();
const router = useRouter();
const goBack = useGoBack();
const toasts = useToasts();
const cache = useQueryCache();
const subscriptionsData = woo.data.subscriptions;

const id = computed(() => Number(route.params.id) || 0);
const isNew = computed(() => !id.value);
const loading = ref(false);
const saving = ref(false);
const dirty = ref(false);
const subscription = ref<Subscription | null>(null);
const context = ref<SubscriptionContext | null>(null);
const items = ref<ItemLine[]>([]);
const shipping = ref<ShippingLine[]>([]);
const fees = ref<FeeLine[]>([]);
const coupons = ref<CouponLine[]>([]);
const customer = ref<Customer | null>(null);
const original = reactive({ dates: {} as Partial<Record<ScheduleDate, string>>, period: '', interval: 1, method: '', meta: '' });

const form = reactive({
	customer_id: 0,
	billing_period: 'month',
	billing_interval: 1,
	dates: { start: '', trial_end: '', next_payment: '', end: '' } as Record<ScheduleDate, string>,
	billing: emptyAddress(),
	shipping: emptyAddress(),
	ship_to_billing: true,
	customer_note: '',
	payment_method: 'manual',
	payment_meta: {} as Record<string, Record<string, string>>,
});

useUnsavedChanges(() => dirty.value && !saving.value, __('Your changes to this subscription have not been saved.'));

/** A fresh subscription starts now and renews a period from now. */
function newSchedule(): void {
	const now = new Date();
	const next = new Date(now);

	next.setMonth(next.getMonth() + 1);
	form.dates = { start: toLocalInput(now.toISOString()), trial_end: '', next_payment: toLocalInput(next.toISOString()), end: '' };
}

watch(
	id,
	async (subscriptionId) => {
		dirty.value = false;

		if (!subscriptionId) {
			newSchedule();
			return;
		}

		loading.value = true;

		try {
			const [data, extra] = await Promise.all([
				wc.request<Subscription>('GET', `subscriptions/${subscriptionId}`),
				fd<SubscriptionContext>('GET', `subscriptions/${subscriptionId}/context`),
			]);
			const lines = linesFromOrder(data, woo.localize);
			const dates = extra.row.dates;
			const method = extra.row.manual ? 'manual' : extra.row.payment_method || 'manual';
			const meta = metaOf(extra, method);

			subscription.value = data;
			context.value = extra;
			items.value = lines.items;
			shipping.value = lines.shipping;
			fees.value = lines.fees;
			coupons.value = lines.coupons;
			Object.assign(form, {
				customer_id: data.customer_id,
				billing_period: data.billing_period,
				billing_interval: Number(data.billing_interval) || 1,
				dates: { start: toLocalInput(dates.start), trial_end: toLocalInput(dates.trial_end), next_payment: toLocalInput(dates.next_payment), end: toLocalInput(dates.end) },
				billing: { ...emptyAddress(), ...data.billing },
				shipping: { ...emptyAddress(), ...data.shipping },
				ship_to_billing: false,
				customer_note: data.customer_note || '',
				payment_method: method,
				payment_meta: meta,
			});
			Object.assign(original, { dates: { ...form.dates }, period: form.billing_period, interval: form.billing_interval, method, meta: JSON.stringify(meta) });
		} catch (error) {
			toasts.error(errorMessage(error));
		} finally {
			loading.value = false;
		}
	},
	{ immediate: true },
);

/** The values of a method's fields, by meta table and key, as the gateway keeps them now. */
function metaOf(data: SubscriptionContext, method: string): Record<string, Record<string, string>> {
	const meta: Record<string, Record<string, string>> = {};

	for (const field of data.payment_methods.find((entry) => entry.id === method)?.fields ?? []) {
		meta[field.table] = { ...meta[field.table], [field.key]: field.value };
	}

	return meta;
}

function touch(): void {
	dirty.value = true;
}

/* Schedule ------------------------------------------------------------- */

const periodOptions = computed(() => (subscriptionsData?.periods ?? []).map((period) => ({ value: period.value, label: period.label })));
const intervalOptions = computed(() => (subscriptionsData?.intervals ?? []).map((interval) => ({ value: String(interval.value), label: interval.label })));

const DATE_LABELS: Record<ScheduleDate, string> = {
	start: __('Start'),
	trial_end: __('Trial end'),
	next_payment: __('Next payment'),
	end: __('End'),
};

/** Whether the plugin lets a date change now; a new subscription has all of them. */
const editable = (key: ScheduleDate) => isNew.value || Boolean(context.value?.editable_dates[key]);

const changedDates = computed(() => DATE_KEYS.filter((key) => form.dates[key] !== (original.dates[key] ?? '')));

const dateErrors = computed(() =>
	scheduleErrors(form.dates, isNew.value ? DATE_KEYS.filter((key) => key !== 'start') : changedDates.value, {
		soon: __('Choose a date at least an hour from now.'),
		afterStart: __('This date must be after the start.'),
		afterTrial: __('This date must not be before the end of the trial.'),
		afterNextPayment: __('The end must be after the next payment.'),
	}),
);

function setDate(key: ScheduleDate, value: string | number): void {
	form.dates = { ...form.dates, [key]: String(value) };
	touch();
}

/* Products ------------------------------------------------------------- */

const productSearch = ref('');
const productResults = ref<Product[]>([]);
const productLoading = ref(false);
const variationPicker = reactive({ product: null as Product | null, variations: [] as Variation[], loading: false });
const VARIABLE_TYPES = ['variable', 'variable-subscription'];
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

	const found = await wc.request<Product[]>('GET', withQuery('products', { search: term, per_page: 8, status: 'publish', _fields: 'id,name,type,price,sku,images,stock_status' })).catch(() => []);

	if (current === productRequest) {
		productResults.value = found;
		productLoading.value = false;
	}
});

function add(product: Product, variation: Variation | null = null): void {
	items.value = addItem(items.value, product, variation);
	productSearch.value = '';
	touch();
}

async function pickProduct(product: Product): Promise<void> {
	if (!VARIABLE_TYPES.includes(product.type)) {
		add(product);
		return;
	}

	Object.assign(variationPicker, { product, variations: [], loading: true });

	const variations = await wc.request<Variation[]>('GET', withQuery(`products/${product.id}/variations`, { per_page: 100, _fields: 'id,attributes,price,sku,stock_status,image,status' })).catch(() => []);

	Object.assign(variationPicker, { variations: variations.filter((variation) => variation.status !== 'private'), loading: false });
}

const visibleItems = computed(() => items.value.filter((line) => !line.removed));

function setQuantity(line: ItemLine, value: string | number): void {
	items.value = items.value.map((item) => (item.key === line.key ? { ...item, quantity: Number(value) || 1 } : item));
	touch();
}

/* Customer ------------------------------------------------------------- */

const customerSearch = ref('');
const customerResults = ref<Customer[]>([]);
const customerLoading = ref(false);
let customerRequest = 0;

const customerLabel = (value: Customer): string => [value.first_name, value.last_name].filter(Boolean).join(' ') || value.email;
const currentCustomerName = computed(() => (customer.value ? customerLabel(customer.value) : [form.billing.first_name, form.billing.last_name].filter(Boolean).join(' ') || form.billing.email));

watch(customerSearch, async (value) => {
	const term = value.trim();
	const current = ++customerRequest;

	if (term.length < 2) {
		customerResults.value = [];
		return;
	}

	customerLoading.value = true;

	const found = await wc.request<Customer[]>('GET', withQuery('customers', { search: term, per_page: 6, role: 'all', _fields: 'id,first_name,last_name,email,avatar_url,billing,shipping' })).catch(() => []);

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
	customerSearch.value = '';
	touch();
}

/* Payment -------------------------------------------------------------- */

const methodOptions = computed(() => (context.value?.payment_methods ?? []).map((method) => ({ value: method.id, label: method.title })));
const methodFields = computed(() => context.value?.payment_methods.find((method) => method.id === form.payment_method)?.fields ?? []);

function setMethod(method: string): void {
	form.payment_method = method;
	form.payment_meta = context.value ? metaOf(context.value, method) : {};
	touch();
}

function setMeta(table: string, key: string, value: string | number): void {
	form.payment_meta = { ...form.payment_meta, [table]: { ...form.payment_meta[table], [key]: String(value) } };
	touch();
}

/* Save ----------------------------------------------------------------- */

const shippingAddress = () => (form.ship_to_billing ? Object.fromEntries(Object.entries(form.billing).filter(([key]) => key !== 'email')) : form.shipping);

async function create(): Promise<void> {
	const dates = Object.fromEntries(DATE_KEYS.filter((key) => form.dates[key]).map((key) => [`${key}_date`, toSubscriptionDate(form.dates[key])]));
	const saved = await wc.request<Subscription>('POST', 'subscriptions', {
		customer_id: form.customer_id,
		billing_period: form.billing_period,
		billing_interval: form.billing_interval,
		...dates,
		billing: form.billing,
		shipping: shippingAddress(),
		customer_note: form.customer_note,
		line_items: visibleItems.value.map((line) => ({ product_id: line.product_id, ...(line.variation_id ? { variation_id: line.variation_id } : {}), quantity: Number(line.quantity) || 1 })),
		// Through update_status(), which schedules the renewals; a raw status would not.
		transition_status: 'active',
	});

	toasts.success(sprintf(__('Subscription #%s created'), saved.number));

	return void router.replace(`/subscription/${saved.id}`);
}

async function update(): Promise<void> {
	const scheduleChanged = changedDates.value.length > 0 || form.billing_period !== original.period || form.billing_interval !== original.interval;

	if (scheduleChanged) {
		await fd('POST', `subscriptions/${id.value}/schedule`, {
			billing_period: form.billing_period,
			billing_interval: form.billing_interval,
			dates: Object.fromEntries(changedDates.value.map((key) => [key, toSubscriptionDate(form.dates[key])])),
		});
	}

	if (form.payment_method !== original.method || JSON.stringify(form.payment_meta) !== original.meta) {
		await fd('POST', `subscriptions/${id.value}/payment`, { method: form.payment_method, meta: form.payment_meta });
	}

	await wc.request<Subscription>('PUT', `subscriptions/${id.value}`, {
		customer_id: form.customer_id,
		billing: form.billing,
		shipping: shippingAddress(),
		customer_note: form.customer_note,
		...orderLinesPayload(
			{ order: subscription.value, items: items.value, shipping: shipping.value, fees: fees.value, coupons: coupons.value },
			{ decimals: woo.currency.decimals ?? 2, toDecimal: woo.toDecimal },
		),
	});

	toasts.success(__('Subscription updated'));

	return void router.replace(`/subscription/${id.value}`);
}

async function save(): Promise<void> {
	if (isNew.value && !form.customer_id) {
		toasts.error(__('Choose the customer of the subscription.'));
		return;
	}

	if (!visibleItems.value.length) {
		toasts.error(__('Add at least one product to the subscription.'));
		return;
	}

	if (Object.keys(dateErrors.value).length) {
		toasts.error(__('Check the dates of the schedule.'));
		return;
	}

	saving.value = true;

	try {
		await (isNew.value ? create() : update());
		dirty.value = false;
		refreshQueries(cache, subscriptionKeys.root, ['woo', 'order-notes']);
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		saving.value = false;
	}
}

const cancelTo = computed(() => (isNew.value ? '/' : `/subscription/${id.value}`));
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
		<template v-if="loading">
			<Skeleton width="18rem" height="2rem" />
			<Skeleton height="24rem" rounded="card" />
		</template>

		<template v-else>
			<PageHeader
				:title="isNew ? __('Add subscription') : sprintf(__('Edit subscription #%s'), subscription?.number ?? String(id))"
				:description="isNew ? __('Create a subscription by hand. It renews manually until a payment method is set.') : currentCustomerName"
				back
				@back="goBack(cancelTo)"
			>
				<template #actions>
					<Button variant="outline" :to="cancelTo">{{ __('Cancel') }}</Button>
					<Button icon="check" :loading="saving" @click="save">{{ isNew ? __('Create subscription') : __('Save subscription') }}</Button>
				</template>
			</PageHeader>

			<div class="fd:grid fd:gap-6 fd:@5xl:grid-cols-3">
				<div class="fd:flex fd:min-w-0 fd:flex-col fd:gap-6 fd:@5xl:col-span-2">
					<Card :title="__('Schedule')">
						<div class="fd:grid fd:gap-4 fd:@xl:grid-cols-2">
							<FormField :label="__('Billing interval')">
								<Select :model-value="String(form.billing_interval)" :options="intervalOptions" @update:model-value="(form.billing_interval = Number($event)), touch()" />
							</FormField>
							<FormField :label="__('Billing period')">
								<Select :model-value="form.billing_period" :options="periodOptions" @update:model-value="(form.billing_period = String($event)), touch()" />
							</FormField>
							<FormField
								v-for="key in DATE_KEYS"
								:key="key"
								:label="DATE_LABELS[key]"
								:error="dateErrors[key]"
								:hint="!editable(key) ? __('The payment method or the status of the subscription does not allow changing this date.') : key === 'end' ? __('Empty: renews until cancelled.') : ''"
							>
								<DatePicker time :model-value="form.dates[key]" :disabled="!editable(key)" @update:model-value="setDate(key, $event)" />
							</FormField>
						</div>
					</Card>

					<Card :title="__('Items')">
						<SearchField v-model="productSearch" :label="__('Search products by name or SKU to add')" :delay="300" />
						<div v-if="productSearch.trim().length >= 2" class="fd:mt-2 fd:rounded-xl fd:border fd:border-ui-border fd:p-1">
							<div v-if="productLoading || variationPicker.loading" class="fd:flex fd:justify-center fd:py-6"><Spinner /></div>
							<template v-else-if="variationPicker.product">
								<button type="button" class="fd:mb-1 fd:flex fd:min-h-11 fd:w-full fd:items-center fd:gap-2 fd:rounded-lg fd:px-3 fd:py-2 fd:text-theme-sm fd:text-ui-muted fd:hover:bg-ui-surface-muted" @click="variationPicker.product = null">
									<Icon icon="arrow-left" :size="16" />
									{{ htmlToText(variationPicker.product.name) }}
								</button>
								<ul :aria-label="__('Variations')">
									<li v-for="variation in variationPicker.variations" :key="variation.id">
										<button type="button" class="fd:flex fd:min-h-11 fd:w-full fd:items-center fd:justify-between fd:gap-3 fd:rounded-lg fd:px-3 fd:py-2 fd:text-left fd:hover:bg-ui-surface-muted" @click="add(variationPicker.product!, variation)">
											<span class="fd:text-theme-sm fd:text-ui-text">{{ variation.attributes.map((attribute) => attribute.option).join(', ') || sprintf(__('Variation #%s'), variation.id) }}</span>
											<span class="fd:whitespace-nowrap fd:text-theme-sm fd:text-ui-muted">{{ woo.price(variation.price) }}</span>
										</button>
									</li>
								</ul>
							</template>
							<p v-else-if="!productResults.length" class="fd:px-3 fd:py-4 fd:text-center fd:text-theme-sm fd:text-ui-muted">{{ __('No products found.') }}</p>
							<ul v-else :aria-label="__('Search results')">
								<li v-for="product in productResults" :key="product.id">
									<button type="button" class="fd:flex fd:min-h-11 fd:w-full fd:items-center fd:gap-3 fd:rounded-lg fd:px-3 fd:py-2 fd:text-left fd:hover:bg-ui-surface-muted" @click="pickProduct(product)">
										<Thumb :src="product.images?.[0]?.src" icon="package" size="fd:size-9" />
										<span class="fd:min-w-0 fd:flex-1">
											<span class="fd:block fd:truncate fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ htmlToText(product.name) }}</span>
											<span class="fd:block fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ product.sku || '—' }}</span>
										</span>
										<span class="fd:whitespace-nowrap fd:text-theme-sm fd:text-ui-muted">{{ VARIABLE_TYPES.includes(product.type) ? `${__('Choose variation')} ›` : woo.price(product.price) }}</span>
									</button>
								</li>
							</ul>
						</div>

						<EmptyState v-if="!visibleItems.length" icon="package" :title="__('No items yet')" :description="__('Search for products above to add them to the subscription.')" />
						<ul v-else class="fd:mt-4 fd:divide-y fd:divide-ui-border fd:rounded-xl fd:border fd:border-ui-border" :aria-label="__('Subscription items')">
							<li v-for="line in visibleItems" :key="line.key" class="fd:flex fd:flex-wrap fd:items-center fd:gap-3 fd:px-3 fd:py-3 fd:@xl:flex-nowrap">
								<Thumb :src="line.image" icon="package" size="fd:size-11" />
								<span class="fd:min-w-0 fd:flex-1">
									<span class="fd:block fd:truncate fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ line.name }}</span>
									<span class="fd:block fd:text-theme-xs fd:text-ui-muted">{{ woo.price(line.price) }}<template v-if="line.sku"> · {{ line.sku }}</template></span>
								</span>
								<div class="fd:w-20">
									<Input :model-value="String(line.quantity)" type="number" min="1" step="1" :aria-label="sprintf(__('Quantity of %s'), line.name)" @update:model-value="setQuantity(line, $event)" />
								</div>
								<IconButton icon="trash" :label="sprintf(__('Remove %s'), line.name)" @click="(items = removeLine(items, line)), touch()" />
							</li>
						</ul>
						<p v-if="!isNew" class="fd:mt-3 fd:text-theme-xs fd:text-ui-muted">{{ __('The recurring total is recalculated when the subscription is saved.') }}</p>
					</Card>

					<Card :title="__('Addresses')">
						<div class="fd:flex fd:flex-col fd:gap-6">
							<div>
								<h4 class="fd:mb-3 fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ __('Billing') }}</h4>
								<AddressFields v-model="form.billing" type="billing" @update:model-value="touch" />
							</div>
							<div>
								<h4 class="fd:mb-3 fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ __('Shipping') }}</h4>
								<FormField :label="__('Same as billing address')" inline><Switch v-model="form.ship_to_billing" @update:model-value="touch" /></FormField>
								<div v-if="!form.ship_to_billing" class="fd:mt-5"><AddressFields v-model="form.shipping" type="shipping" @update:model-value="touch" /></div>
							</div>
						</div>
					</Card>
				</div>

				<div class="fd:flex fd:min-w-0 fd:flex-col fd:gap-6">
					<Card :title="__('Customer')">
						<div v-if="form.customer_id" class="fd:flex fd:items-center fd:gap-3">
							<Avatar :src="customer?.avatar_url || ''" :name="currentCustomerName" :size="40" />
							<div class="fd:min-w-0 fd:flex-1">
								<p class="fd:truncate fd:font-medium fd:text-ui-text">{{ currentCustomerName }}</p>
								<p class="fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ customer?.email || form.billing.email }}</p>
							</div>
						</div>
						<div class="fd:mt-3">
							<SearchField v-model="customerSearch" :label="form.customer_id ? __('Change customer') : __('Search customers by name or email')" :delay="300" />
							<div v-if="customerSearch.trim().length >= 2" class="fd:mt-2 fd:rounded-xl fd:border fd:border-ui-border fd:p-1">
								<div v-if="customerLoading" class="fd:flex fd:justify-center fd:py-6"><Spinner /></div>
								<p v-else-if="!customerResults.length" class="fd:px-3 fd:py-4 fd:text-center fd:text-theme-sm fd:text-ui-muted">{{ __('No customers found.') }}</p>
								<ul v-else :aria-label="__('Customers')">
									<li v-for="result in customerResults" :key="result.id">
										<button type="button" class="fd:flex fd:min-h-11 fd:w-full fd:items-center fd:gap-3 fd:rounded-lg fd:px-3 fd:py-2 fd:text-left fd:hover:bg-ui-surface-muted" @click="selectCustomer(result)">
											<Avatar :src="result.avatar_url || ''" :name="customerLabel(result)" :size="32" />
											<span class="fd:min-w-0">
												<span class="fd:block fd:truncate fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ customerLabel(result) }}</span>
												<span class="fd:block fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ result.email }}</span>
											</span>
										</button>
									</li>
								</ul>
							</div>
						</div>
					</Card>

					<Card v-if="!isNew" :title="__('Payment')">
						<FormField :label="__('Payment method')">
							<Select :model-value="form.payment_method" :options="methodOptions" @update:model-value="setMethod(String($event))" />
						</FormField>
						<FormField v-for="field in methodFields" :key="`${field.table}-${field.key}`" :label="field.label" class="fd:mt-4">
							<Input :model-value="form.payment_meta[field.table]?.[field.key] ?? ''" :readonly="field.disabled" @update:model-value="setMeta(field.table, field.key, $event)" />
						</FormField>
						<p class="fd:mt-3 fd:text-theme-xs fd:text-ui-muted">{{ __('Only the methods whose gateway lets an admin change it are listed.') }}</p>
					</Card>
					<Notice v-else tone="info">{{ __('A subscription created here renews manually: the customer gets a renewal order to pay each period.') }}</Notice>

					<Card :title="__('Customer note')">
						<FormField :label="__('Note')"><Textarea v-model="form.customer_note" :rows="3" @update:model-value="touch" /></FormField>
					</Card>
				</div>
			</div>
		</template>
	</div>
</template>
