<script setup lang="ts">
import { computed, defineAsyncComponent, reactive, ref, watch } from 'vue';
import { useToasts } from '@/composables/useToasts';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import { useSessionStore } from '@/stores/session';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Notice from '@/ui/Notice.vue';
import Select from '@/ui/Select.vue';
import Switch from '@/ui/Switch.vue';
import type { Category, Product } from '@/shared/woo/types';
import SidePanel from '../components/SidePanel.vue';
import Thumb from '../components/Thumb.vue';
import { useShippingClasses, useUpdateProduct } from '../queries';
import { useWooStore } from '../store';
import CategoryChecklist from './CategoryChecklist.vue';
import { tagsPayload } from './productFormat';

/**
 * The fields of a product that change most (name, prices, stock, shipping, categories, tags), in a
 * side panel over the list, without opening the full editor.
 */
// Only a store with a plugin that adds fields here needs this form: it arrives when the panel opens.
const ExtensionFieldsCard = defineAsyncComponent(() => import('@/ui/ExtensionFieldsCard.vue'));

const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{ product: Product | null; categories: Category[] }>();

const emit = defineEmits<{ saved: [product: Product] }>();

const woo = useWooStore();
const session = useSessionStore();
const toasts = useToasts();
const updateProduct = useUpdateProduct();
const shippingClassesQuery = useShippingClasses();

const emptyForm = () => ({
	name: '',
	slug: '',
	status: 'publish',
	catalog_visibility: 'visible',
	featured: false,
	sku: '',
	regular_price: '',
	sale_price: '',
	manage_stock: false,
	stock_quantity: '',
	stock_status: 'instock',
	backorders: 'no',
	weight: '',
	length: '',
	width: '',
	height: '',
	shipping_class: '',
	categories: [] as number[],
	tags: '',
});

const form = reactive(emptyForm());
const errors = ref<Partial<Record<'name' | 'sale_price' | 'stock_quantity', string>>>({});

const isVariable = computed(() => props.product?.type === 'variable');
const isGrouped = computed(() => ['grouped', 'external'].includes(props.product?.type ?? ''));
const typeLabel = computed(() => woo.data.product_types.find((type) => type.value === props.product?.type)?.label ?? props.product?.type ?? '');
const editUrl = computed(() => (props.product ? `${session.urls.admin}post.php?post=${props.product.id}&action=edit` : '#'));

watch(
	() => [open.value, props.product?.id],
	() => {
		const product = props.product;

		if (!open.value || !product) {
			return;
		}

		errors.value = {};
		Object.assign(form, {
			name: htmlToText(product.name),
			slug: product.slug || '',
			status: product.status || 'publish',
			catalog_visibility: product.catalog_visibility || 'visible',
			featured: Boolean(product.featured),
			sku: product.sku || '',
			regular_price: woo.localize(product.regular_price),
			sale_price: woo.localize(product.sale_price),
			manage_stock: product.manage_stock === true,
			stock_quantity: product.stock_quantity === null || product.stock_quantity === undefined ? '' : String(product.stock_quantity),
			stock_status: product.stock_status || 'instock',
			backorders: product.backorders || 'no',
			weight: product.weight || '',
			length: product.dimensions?.length || '',
			width: product.dimensions?.width || '',
			height: product.dimensions?.height || '',
			shipping_class: product.shipping_class || '',
			categories: (product.categories ?? []).map((category) => category.id),
			tags: (product.tags ?? []).map((tag) => htmlToText(tag.name)).join(', '),
		});
	},
	{ immediate: true },
);

const statusOptions = [
	{ value: 'publish', label: __('Published') },
	{ value: 'draft', label: __('Draft') },
	{ value: 'pending', label: __('Pending review') },
	{ value: 'private', label: __('Private') },
];

const visibilityOptions = [
	{ value: 'visible', label: __('Shop and search results') },
	{ value: 'catalog', label: __('Shop only') },
	{ value: 'search', label: __('Search results only') },
	{ value: 'hidden', label: __('Hidden') },
];

const backorderOptions = [
	{ value: 'no', label: __('Do not allow') },
	{ value: 'notify', label: __('Allow, but notify customer') },
	{ value: 'yes', label: __('Allow') },
];

function validate(): boolean {
	const next: typeof errors.value = {};

	if (!form.name.trim()) {
		next.name = __('The product name is required.');
	}

	const regular = Number(woo.toDecimal(form.regular_price));
	const sale = Number(woo.toDecimal(form.sale_price));

	if (!isVariable.value && form.sale_price !== '' && form.regular_price !== '' && sale >= regular) {
		next.sale_price = __('The sale price must be lower than the regular price.');
	}

	if (form.manage_stock && form.stock_quantity !== '' && !Number.isFinite(Number(form.stock_quantity))) {
		next.stock_quantity = __('Enter a valid quantity.');
	}

	errors.value = next;

	return !Object.keys(next).length;
}

function payload(): Record<string, unknown> {
	const data: Record<string, unknown> = {
		name: form.name.trim(),
		slug: form.slug.trim(),
		status: form.status,
		catalog_visibility: form.catalog_visibility,
		featured: form.featured,
		sku: form.sku.trim(),
		categories: form.categories.map((id) => ({ id })),
		tags: tagsPayload(form.tags, props.product?.tags ?? []),
		weight: String(form.weight || ''),
		dimensions: { length: String(form.length || ''), width: String(form.width || ''), height: String(form.height || '') },
		shipping_class: form.shipping_class,
	};

	if (!isVariable.value && !isGrouped.value) {
		data.regular_price = woo.toDecimal(form.regular_price);
		data.sale_price = woo.toDecimal(form.sale_price);
	}

	// A variable product tracking stock per variation keeps the parent's choice as it is.
	if (!isVariable.value || !form.manage_stock) {
		data.manage_stock = form.manage_stock;
	}

	if (form.manage_stock) {
		data.stock_quantity = form.stock_quantity === '' ? null : Number(form.stock_quantity);
		data.backorders = form.backorders;
	} else if (!isVariable.value) {
		data.stock_status = form.stock_status;
	}

	return data;
}

async function save(): Promise<void> {
	if (!props.product || !validate()) {
		return;
	}

	const updated = await updateProduct.mutateAsync({ id: props.product.id, data: payload() });

	toasts.success(__('Product updated'));
	emit('saved', updated);
	open.value = false;
}
</script>

<template>
	<SidePanel v-model:open="open" :title="__('Quick edit')">
		<form v-if="product" id="fd-product-quick-edit" class="fd:flex fd:flex-col fd:gap-6" novalidate @submit.prevent="save">
			<div class="fd:flex fd:items-center fd:gap-4 fd:rounded-xl fd:border fd:border-ui-border fd:p-3">
				<Thumb :src="product.images?.[0]?.src" size="fd:size-14" />
				<div class="fd:min-w-0 fd:flex-1">
					<p class="fd:truncate fd:text-theme-sm fd:font-medium fd:text-ui-text">#{{ product.id }} · {{ typeLabel }}</p>
					<a :href="editUrl" class="fd:text-theme-xs fd:font-medium fd:text-ui-primary fd:hover:underline">{{ __('Open full editor') }}</a>
				</div>
			</div>

			<section class="fd:flex fd:flex-col fd:gap-4">
				<h2 class="fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ __('General') }}</h2>
				<FormField :label="__('Name')" :error="errors.name" required>
					<Input v-model="form.name" />
				</FormField>
				<div class="fd:grid fd:gap-4 fd:@container fd:sm:grid-cols-2">
					<FormField :label="__('Slug')"><Input v-model="form.slug" /></FormField>
					<FormField :label="__('SKU')"><Input v-model="form.sku" /></FormField>
					<FormField :label="__('Status')"><Select v-model="form.status" :options="statusOptions" /></FormField>
					<FormField :label="__('Catalog visibility')"><Select v-model="form.catalog_visibility" :options="visibilityOptions" /></FormField>
				</div>
				<FormField :label="__('Featured product')" inline><Switch v-model="form.featured" /></FormField>
			</section>

			<section class="fd:flex fd:flex-col fd:gap-4 fd:border-t fd:border-ui-border fd:pt-6">
				<h2 class="fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ __('Pricing') }}</h2>
				<Notice v-if="isVariable">{{ __('Prices of variable products are managed in each variation. Open the variations from the list to edit them.') }}</Notice>
				<div v-else-if="!isGrouped" class="fd:grid fd:gap-4 fd:sm:grid-cols-2">
					<FormField :label="`${__('Regular price')} (${woo.currency.symbol})`"><Input v-model="form.regular_price" inputmode="decimal" /></FormField>
					<FormField :label="`${__('Sale price')} (${woo.currency.symbol})`" :error="errors.sale_price"><Input v-model="form.sale_price" inputmode="decimal" /></FormField>
				</div>
			</section>

			<section class="fd:flex fd:flex-col fd:gap-4 fd:border-t fd:border-ui-border fd:pt-6">
				<h2 class="fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ __('Inventory') }}</h2>
				<FormField :label="__('Track stock quantity')" inline><Switch v-model="form.manage_stock" /></FormField>
				<div v-if="form.manage_stock" class="fd:grid fd:gap-4 fd:sm:grid-cols-2">
					<FormField :label="__('Quantity')" :error="errors.stock_quantity"><Input v-model="form.stock_quantity" type="number" step="1" /></FormField>
					<FormField :label="__('Allow backorders?')"><Select v-model="form.backorders" :options="backorderOptions" /></FormField>
				</div>
				<FormField v-else-if="!isVariable" :label="__('Stock status')"><Select v-model="form.stock_status" :options="woo.stockStatuses" /></FormField>
			</section>

			<section class="fd:flex fd:flex-col fd:gap-4 fd:border-t fd:border-ui-border fd:pt-6">
				<h2 class="fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ __('Shipping') }}</h2>
				<div class="fd:grid fd:grid-cols-2 fd:gap-4 fd:sm:grid-cols-4">
					<FormField :label="`${__('Weight')} (${woo.data.weight_unit})`"><Input v-model="form.weight" inputmode="decimal" /></FormField>
					<FormField :label="`${__('Length')} (${woo.data.dimension_unit})`"><Input v-model="form.length" inputmode="decimal" /></FormField>
					<FormField :label="`${__('Width')} (${woo.data.dimension_unit})`"><Input v-model="form.width" inputmode="decimal" /></FormField>
					<FormField :label="`${__('Height')} (${woo.data.dimension_unit})`"><Input v-model="form.height" inputmode="decimal" /></FormField>
				</div>
				<FormField :label="__('Shipping class')">
					<Select v-model="form.shipping_class" :options="[{ value: '', label: __('No shipping class') }, ...(shippingClassesQuery.data.value ?? [])]" />
				</FormField>
			</section>

			<section class="fd:flex fd:flex-col fd:gap-4 fd:border-t fd:border-ui-border fd:pt-6">
				<h2 class="fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ __('Organization') }}</h2>
				<CategoryChecklist v-model="form.categories" :categories="categories" :label="__('Categories')" />
				<FormField :label="__('Tags')" :hint="__('Separate tags with commas.')"><Input v-model="form.tags" /></FormField>
			</section>
			<ExtensionFieldsCard :target="open && product ? { scope: 'product-quick-edit', id: product.id } : null" :title="__('From extensions')" :classic-url="editUrl" plain class="fd:border-t fd:border-ui-border fd:pt-6" />
		</form>
		<template #footer>
			<Button variant="outline" @click="open = false">{{ __('Cancel') }}</Button>
			<Button type="submit" form="fd-product-quick-edit" :loading="updateProduct.isLoading.value">{{ __('Save changes') }}</Button>
		</template>
	</SidePanel>
</template>
