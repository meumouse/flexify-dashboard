<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useListExtensions } from '@/composables/useListExtensions';
import { useToasts } from '@/composables/useToasts';
import { __, sprintf } from '@/core/i18n';
import Badge, { type BadgeTone } from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import ExtensionFieldsCard from '@/ui/ExtensionFieldsCard.vue';
import Checkbox from '@/ui/Checkbox.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import DatePicker from '@/ui/DatePicker.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Select from '@/ui/Select.vue';
import ExtensionCell from '@/ui/ExtensionCell.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import Textarea from '@/ui/Textarea.vue';
import type { Coupon } from '@/shared/woo/types';
import ListPanel from '../components/ListPanel.vue';
import SearchField from '../components/SearchField.vue';
import SidePanel from '../components/SidePanel.vue';
import { useWooApi } from '../api';
import { useCoupons, useWooMutation, wooKeys } from '../queries';
import { useWooStore } from '../store';
import { couponCode, couponForm, couponPayload, couponState, emptyCouponForm, isPercentType, isRecurringType, type CouponForm } from './couponForm';

/** Discount codes: the list, and an editor with a code generator, restrictions and usage limits. */

const woo = useWooStore();
const { wc } = useWooApi();
const confirm = useConfirm();
const toasts = useToasts();

const search = ref('');
const page = ref(1);
const perPage = ref(20);
const editorOpen = ref(false);
const form = reactive<CouponForm>(emptyCouponForm());
const errors = ref<Partial<Record<'code' | 'amount', string>>>({});

const query = useCoupons(() => ({ page: page.value, per_page: perPage.value, search: search.value, orderby: 'date', order: 'desc' }));
const rows = computed(() => query.data.value?.items ?? []);
// The columns and the row links other plugins add to WooCommerce's list of coupons.
const extensions = useListExtensions({ list: 'coupons' }, () => rows.value.map((coupon) => coupon.id), { rootKey: wooKeys.couponsRoot });

const saveCoupon = useWooMutation<Coupon, { id: number | null; data: Record<string, unknown> }>(
	({ id, data }) => wc.request<Coupon>(id ? 'PUT' : 'POST', id ? `coupons/${id}` : 'coupons', data),
	[wooKeys.couponsRoot],
);
const trashCoupon = useWooMutation<Coupon, number>((id) => wc.request<Coupon>('DELETE', `coupons/${id}`), [wooKeys.couponsRoot]);

const typeOptions = [
	{ value: 'percent', label: __('Percentage discount') },
	{ value: 'fixed_cart', label: __('Fixed cart discount') },
	{ value: 'fixed_product', label: __('Fixed product discount') },
	// Sign-up fee and recurring discounts, when WooCommerce Subscriptions is active.
	...(woo.data.subscriptions?.coupon_types ?? []),
];

const typeLabel = (type: string): string => typeOptions.find((option) => option.value === type)?.label ?? type;
const discountLabel = (coupon: Coupon): string => (isPercentType(coupon.discount_type) ? `${Number(coupon.amount).toLocaleString()}%` : woo.price(coupon.amount));
const formatDate = (value?: string | null): string => (value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value)) : '—');
const stateTone: Record<string, BadgeTone> = { draft: 'neutral', expired: 'danger', 'used-up': 'warning', active: 'success' };
const stateLabel = (coupon: Coupon): string => ({ draft: __('Draft'), expired: __('Expired'), 'used-up': __('Used up'), active: __('Active') })[couponState(coupon)];

const columns = computed<TableColumn[]>(() => [
	{ key: 'code', label: __('Code') },
	{ key: 'amount', label: __('Discount') },
	{ key: 'usage', label: __('Usage'), hideOnMobile: true },
	{ key: 'expires', label: __('Expires') },
	{ key: 'status', label: __('Status') },
	...extensions.columns.value.map<TableColumn>((column) => ({ key: column.slot, label: column.label })),
	{ key: 'actions', label: __('Actions'), srOnly: true, align: 'right' },
]);

function openEditor(coupon: Coupon | null = null): void {
	errors.value = {};
	Object.assign(form, coupon ? couponForm(coupon, woo.localize) : emptyCouponForm());
	editorOpen.value = true;
}

async function save(): Promise<void> {
	const next: typeof errors.value = {};

	if (!form.code.trim()) {
		next.code = __('The coupon code is required.');
	}

	if (isPercentType(form.discount_type) && Number(woo.toDecimal(form.amount)) > 100) {
		next.amount = __('A percentage discount cannot be higher than 100.');
	}

	errors.value = next;

	if (Object.keys(next).length) {
		return;
	}

	await saveCoupon.mutateAsync({ id: form.id, data: couponPayload(form, woo.toDecimal) });
	toasts.success(form.id ? __('Coupon updated') : __('Coupon created'));
	editorOpen.value = false;
}

async function copyCode(coupon: Coupon): Promise<void> {
	try {
		await navigator.clipboard.writeText(coupon.code);
		toasts.success(__('Coupon code copied'));
	} catch {
		toasts.error(__('Could not copy the code'));
	}
}

async function remove(coupon: Coupon): Promise<void> {
	if (await confirm({ title: __('Move coupon to trash?'), message: coupon.code, confirmLabel: __('Move to trash'), danger: true })) {
		await trashCoupon.mutateAsync(coupon.id);
		toasts.success(__('Coupon moved to the trash'));
	}
}

const actions = (): DropdownItem[] => [
	{ id: 'edit', label: __('Edit'), icon: 'edit' },
	{ id: 'copy', label: __('Copy code'), icon: 'copy' },
	{ id: 'sep', label: '', separator: true },
	{ id: 'trash', label: __('Move to trash'), icon: 'trash', danger: true },
];

function onAction(coupon: Coupon, id: string): void {
	if (id === 'edit') openEditor(coupon);
	if (id === 'copy') void copyCode(coupon);
	if (id === 'trash') void remove(coupon);
}

function setSearch(value: string): void {
	search.value = value;
	page.value = 1;
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
		<PageHeader :title="__('Coupons')" :description="__('Create discount codes for your customers.')">
			<template #actions>
				<Button variant="outline" icon="arrow-up-right" :href="woo.data.urls.classic_coupons">{{ __('Classic screen') }}</Button>
				<Button icon="plus" @click="openEditor()">{{ __('Add coupon') }}</Button>
			</template>
		</PageHeader>

		<ListPanel
			:busy="query.isLoading.value && !query.isPending.value"
			:total="query.data.value?.total ?? 0"
			:total-pages="query.data.value?.totalPages ?? 0"
			:page="page"
			:per-page="perPage"
			@update:page="page = $event"
			@update:per-page="(perPage = $event), (page = 1)"
		>
			<template #search>
				<SearchField :model-value="search" :label="__('Search coupons')" @update:model-value="setSearch" />
			</template>

			<Table :columns="columns" :rows="rows" row-key="id" :loading="query.isPending.value" :error="query.error.value" :caption="__('Coupons')">
				<template #cell-code="{ row }">
					<div class="fd:min-w-0 fd:text-left fd:@3xl:min-w-40">
						<button
							type="button"
							class="fd:min-h-11 fd:rounded-lg fd:border fd:border-dashed fd:border-ui-border fd:px-2 fd:font-mono fd:text-theme-sm fd:font-medium fd:uppercase fd:text-ui-text fd:hover:border-ui-primary"
							@click="openEditor(row)"
						>
							{{ row.code }}
						</button>
						<p v-if="row.description" class="fd:mt-1 fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ row.description }}</p>
					</div>
				</template>
				<template #cell-amount="{ row }">
					<span class="fd:whitespace-nowrap">
						<span class="fd:block fd:font-medium fd:text-ui-text">{{ discountLabel(row) }}</span>
						<span class="fd:block fd:text-theme-xs fd:text-ui-muted">{{ typeLabel(row.discount_type) }}<template v-if="row.free_shipping"> · {{ __('Free shipping') }}</template></span>
					</span>
				</template>
				<template #cell-usage="{ row }">
					<span class="fd:whitespace-nowrap">{{ row.usage_limit ? `${row.usage_count ?? 0} / ${row.usage_limit}` : sprintf(__('%d used'), row.usage_count || 0) }}</span>
				</template>
				<template #cell-expires="{ row }">
					<span :class="['fd:whitespace-nowrap', couponState(row) === 'expired' ? 'fd:text-ui-danger' : '']">{{ formatDate(row.date_expires) }}</span>
				</template>
				<template #cell-status="{ row }">
					<Badge :tone="stateTone[couponState(row)]">{{ stateLabel(row) }}</Badge>
				</template>
				<template v-for="column in extensions.columns.value" #[`cell-${column.slot}`]="{ row }">
					<ExtensionCell :column="column.key" :html="extensions.cell(row.id, column.key)" :loading="extensions.isLoading.value" />
				</template>
				<template #cell-actions="{ row }">
					<Dropdown :items="[...actions(), ...extensions.rowActions(row.id)]" :label="sprintf(__('Actions for %s'), row.code)" sheet @select="onAction(row, $event)">
						<template #trigger="{ toggle, attrs }">
							<IconButton icon="dots-vertical" :label="sprintf(__('Actions for %s'), row.code)" v-bind="attrs" @click="toggle" />
						</template>
					</Dropdown>
				</template>
				<template #empty>
					<EmptyState icon="gift" :title="search ? __('No coupons match your search') : __('No coupons yet')" :description="__('Coupons give customers a discount at checkout.')" />
				</template>
			</Table>
		</ListPanel>

		<SidePanel v-model:open="editorOpen" :title="form.id ? __('Edit coupon') : __('Add coupon')" width="min(40rem, 94vw)">
			<form id="fd-coupon-form" class="fd:flex fd:flex-col fd:gap-6" novalidate @submit.prevent="save">
				<section class="fd:flex fd:flex-col fd:gap-4">
					<div class="fd:flex fd:items-end fd:gap-2">
						<div class="fd:min-w-0 fd:flex-1">
							<FormField :label="__('Coupon code')" :error="errors.code" required><Input v-model="form.code" autocapitalize="characters" :spellcheck="false" /></FormField>
						</div>
						<IconButton icon="sparkles" :label="__('Generate code')" variant="outline" @click="form.code = couponCode()" />
					</div>
					<FormField :label="__('Description (optional)')"><Textarea v-model="form.description" :rows="2" /></FormField>
				</section>

				<section class="fd:flex fd:flex-col fd:gap-4">
					<h2 class="fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ __('Discount') }}</h2>
					<div class="fd:grid fd:gap-4 fd:sm:grid-cols-2">
						<FormField :label="__('Discount type')"><Select v-model="form.discount_type" :options="typeOptions" /></FormField>
						<FormField :label="isPercentType(form.discount_type) ? sprintf(__('Amount (%s)'), '%') : sprintf(__('Amount (%s)'), woo.currency.symbol)" :error="errors.amount">
							<Input v-model="form.amount" inputmode="decimal" />
						</FormField>
						<FormField :label="__('Expiry date')" :hint="__('Leave empty for a coupon that never expires.')"><DatePicker v-model="form.date_expires" /></FormField>
						<FormField v-if="isRecurringType(form.discount_type)" :label="__('Active for how many payments')" :hint="__('Leave empty to apply the discount to every renewal.')">
							<Input v-model="form.number_payments" type="number" min="1" step="1" :placeholder="__('Unlimited')" />
						</FormField>
					</div>
					<Checkbox v-model="form.free_shipping" :label="__('Allow free shipping')" :description="__('Requires a free shipping method that accepts coupons.')" />
				</section>

				<section class="fd:flex fd:flex-col fd:gap-4">
					<h2 class="fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ __('Usage restrictions') }}</h2>
					<div class="fd:grid fd:gap-4 fd:sm:grid-cols-2">
						<FormField :label="sprintf(__('Minimum spend (%s)'), woo.currency.symbol)"><Input v-model="form.minimum_amount" inputmode="decimal" /></FormField>
						<FormField :label="sprintf(__('Maximum spend (%s)'), woo.currency.symbol)"><Input v-model="form.maximum_amount" inputmode="decimal" /></FormField>
					</div>
					<FormField :label="__('Allowed emails')" :hint="__('Separate emails with commas. Use * as a wildcard, e.g. *@example.com.')"><Input v-model="form.email_restrictions" /></FormField>
					<Checkbox v-model="form.individual_use" :label="__('Individual use only')" :description="__('The coupon cannot be combined with other coupons.')" />
					<Checkbox v-model="form.exclude_sale_items" :label="__('Exclude sale items')" />
				</section>

				<section class="fd:flex fd:flex-col fd:gap-4">
					<h2 class="fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ __('Usage limits') }}</h2>
					<div class="fd:grid fd:gap-4 fd:sm:grid-cols-2">
						<FormField :label="__('Usage limit per coupon')"><Input v-model="form.usage_limit" type="number" min="0" step="1" :placeholder="__('Unlimited')" /></FormField>
						<FormField :label="__('Usage limit per user')"><Input v-model="form.usage_limit_per_user" type="number" min="0" step="1" :placeholder="__('Unlimited')" /></FormField>
					</div>
				</section>
				<ExtensionFieldsCard :target="editorOpen && form.id ? { scope: 'coupon', id: form.id } : null" :title="__('From extensions')" plain class="fd:border-t fd:border-ui-border fd:pt-6" />
			</form>
			<template #footer>
				<Button variant="outline" @click="editorOpen = false">{{ __('Cancel') }}</Button>
				<Button type="submit" form="fd-coupon-form" :loading="saveCoupon.isLoading.value">{{ __('Save coupon') }}</Button>
			</template>
		</SidePanel>
	</div>
</template>
