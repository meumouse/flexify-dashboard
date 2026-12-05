<script setup lang="ts">
import { useQueryCache } from '@pinia/colada';
import { computed, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useConfirm } from '@/composables/useConfirm';
import { useMediaPicker } from '@/composables/useMediaPicker';
import { useScreenLayout, type LayoutCard } from '@/composables/useScreenLayout';
import { useToasts } from '@/composables/useToasts';
import { errorMessage, isNotFound } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { AcfSections } from '@/modules/acf/lazy';
import { useAcfSection } from '@/modules/acf/useAcfSection';
import { SeoFields } from '@/modules/seo/lazy';
import { useSeoSection } from '@/modules/seo/useSeoSection';
import { useSessionStore } from '@/stores/session';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import CardArranger from '@/ui/CardArranger.vue';
import CardColumns from '@/ui/CardColumns.vue';
import Checkbox from '@/ui/Checkbox.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EntityPicker from '@/ui/EntityPicker.vue';
import EmptyState from '@/ui/EmptyState.vue';
import DatePicker from '@/ui/DatePicker.vue';
import FormField from '@/ui/FormField.vue';
import Icon from '@/ui/icons/Icon.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import RichText from '@/ui/RichText.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Switch from '@/ui/Switch.vue';
import Tabs from '@/ui/Tabs.vue';
import Textarea from '@/ui/Textarea.vue';
import type { Category, Product } from '@/shared/woo/types';
import { useWooApi } from '../../api';
import { useBrands, useCategories, useShippingClasses, wooKeys } from '../../queries';
import { useGoBack } from '../../shared/routeFilters';
import { useUnsavedChanges } from '../../shared/useUnsavedChanges';
import { useWooStore } from '../../store';
import CategoryChecklist from '../CategoryChecklist.vue';
import ProductAttributes from './ProductAttributes.vue';
import ProductDataPanels from './ProductDataPanels.vue';
import ProductPicker from './ProductPicker.vue';
import ProductVariationsEditor from './ProductVariationsEditor.vue';
import { customFields, emptyProductForm, productPayload, productShape, productToForm, validateProductForm, type ProductForm, type ProductFormErrors } from './productForm';
import { panelMetaKeys, panelShowsFor, panelValues } from '@/shared/woo/productPanels';
import { refreshQueries } from '@/core/queries';

/**
 * The full product editor: general data, pricing, inventory, shipping, attributes, variations,
 * linked products, images, categories and tags. `#/new` creates, `#/product/<id>` edits.
 */

/** A literal `https://` attribute trips the template type checker; a binding does not. */
const URL_PLACEHOLDER = 'https://';

const woo = useWooStore();
const session = useSessionStore();
const { wc } = useWooApi();
const route = useRoute();
const router = useRouter();
const goBack = useGoBack();
const confirm = useConfirm();
const toasts = useToasts();
const pickMedia = useMediaPicker();
const brandsQuery = useBrands();
const brandOptions = computed(() => (brandsQuery.data.value ?? []).map((brand) => ({ value: String(brand.id), label: brand.name })));
const cache = useQueryCache();

const id = ref(0);
const isNew = computed(() => !id.value);
const loading = ref(false);
const notFound = ref(false);
/** A load that failed for another reason than the product being gone: shown with another try. */
const loadError = ref<unknown>(null);
const saving = ref(false);
const product = ref<Product | null>(null);
const panels = computed(() => woo.data.product_data_panels ?? []);
const form = reactive<ProductForm>(emptyProductForm(panels.value));
const errors = ref<ProductFormErrors>({});
const savedSnapshot = ref(JSON.stringify(form));
const variationsDirty = ref(false);
const newCategory = ref('');
const descriptionTab = ref('description');
const variationsEditor = ref<InstanceType<typeof ProductVariationsEditor> | null>(null);

const categoriesQuery = useCategories();
const shippingClassesQuery = useShippingClasses();
const categories = computed(() => categoriesQuery.data.value ?? []);

// The fields Advanced Custom Fields adds to this product. Its location rules look at what the form
// holds: a group located at a product category shows as soon as the category is ticked.
const acf = useAcfSection(() =>
	loading.value || notFound.value || loadError.value
		? null
		: { object: 'post', id: id.value, context: { post_type: 'product', post_status: form.status, post_terms: { product_cat: form.categories } } },
);

// What the site's SEO plugin stores for this product, when there is one. Its variables read the
// product as the form holds it; the start of the description is enough for the ones that quote it.
const seo = useSeoSection(
	() => (loading.value || notFound.value || loadError.value ? null : { object: 'post', id: id.value, type: 'product' }),
	() => ({ title: form.name, excerpt: form.short_description, content: form.description.slice(0, 2000), slug: form.slug }),
);

const snapshot = computed(() => JSON.stringify(form));
const isDirty = computed(() => snapshot.value !== savedSnapshot.value || variationsDirty.value || acf.dirty.value || seo.dirty.value);
const shape = computed(() => productShape(form));
const attributesDirty = computed(() => JSON.stringify(form.attributes) !== JSON.stringify((JSON.parse(savedSnapshot.value) as ProductForm).attributes));
const featuredImage = computed(() => form.images[0] ?? null);
const gallery = computed(() => form.images.slice(1));
const classicUrl = computed(() =>
	isNew.value ? `${session.urls.admin}post-new.php?post_type=product&fd_classic=1` : `${session.urls.admin}post.php?post=${id.value}&action=edit&fd_classic=1`,
);

useUnsavedChanges(() => isDirty.value && !saving.value, __('Your changes to this product have not been saved.'));

function fill(data: Product): void {
	product.value = data;
	Object.assign(form, productToForm(data, woo.localize, panels.value));
	savedSnapshot.value = JSON.stringify(form);
}

async function load(routeId: number): Promise<void> {
	id.value = routeId;
	notFound.value = false;
	loadError.value = null;
	product.value = null;

	if (!routeId) {
		Object.assign(form, emptyProductForm(panels.value));
		savedSnapshot.value = JSON.stringify(form);
		return;
	}

	loading.value = true;

	try {
		fill(await wc.request<Product>('GET', `products/${routeId}`));
	} catch (error) {
		if (isNotFound(error)) {
			notFound.value = true;
		} else {
			loadError.value = error;
		}
	} finally {
		loading.value = false;
	}
}

watch(
	() => Number(route.params.id) || 0,
	(routeId) => {
		// Saving a new product replaces `#/new` with `#/product/<id>`: the editor already holds it.
		if (routeId && routeId === id.value && product.value) {
			return;
		}

		void load(routeId);
	},
	{ immediate: true },
);

async function save(status = form.status): Promise<void> {
	errors.value = validateProductForm(form, woo.toDecimal);

	if (Object.keys(errors.value).length) {
		toasts.error(__('Please review the highlighted fields'));
		return;
	}

	// The product is not saved while one of its custom fields is refused.
	if (!(await acf.validate())) {
		return;
	}

	saving.value = true;

	try {
		const variationsSaved = variationsEditor.value ? await variationsEditor.value.save() : true;
		const payload = productPayload(form, {
			status,
			isNew: isNew.value,
			existingTags: product.value?.tags ?? [],
			toDecimal: woo.toDecimal,
			cogs: woo.has('cost_of_goods_sold'),
			existingFields: product.value ? customFields(product.value, panelMetaKeys(panels.value)) : [],
			panels: panels.value,
			existingPanels: product.value ? panelValues(panels.value, product.value.flexify_product_data) : panelValues(panels.value),
		});
		const data = isNew.value ? await wc.request<Product>('POST', 'products', payload) : await wc.request<Product>('PUT', `products/${id.value}`, payload);
		const created = isNew.value;

		// The custom fields go after the product, which has an id by now. A failure there is
		// toasted by the section; the product itself is saved.
		await acf.save(data.id);
		// So do the SEO plugin's fields.
		await seo.save(data.id);

		fill(data);
		variationsDirty.value = false;
		id.value = data.id;
		refreshQueries(cache, wooKeys.productsRoot);
		refreshQueries(cache, wooKeys.summary);

		if (variationsSaved) {
			toasts.success(status === 'publish' && data.status === 'publish' ? __('Product saved and published') : __('Product saved'));
		}

		if (created) {
			await router.replace(`/product/${data.id}`);
		}
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		saving.value = false;
	}
}

async function chooseFeatured(): Promise<void> {
	const [image] = await pickMedia({ title: __('Product image'), button: __('Set product image'), type: 'image' });

	if (image) {
		form.images = [{ id: image.id, src: image.src, alt: image.alt }, ...form.images.slice(1).filter((item) => item.id !== image.id)];
	}
}

async function addGallery(): Promise<void> {
	const images = await pickMedia({ title: __('Product gallery'), button: __('Add to gallery'), multiple: true, type: 'image' });
	const known = new Set(form.images.map((image) => image.id));

	// Without a product image, the first gallery image becomes it: the order is the meaning.
	form.images = [...form.images, ...images.filter((image) => !known.has(image.id)).map((image) => ({ id: image.id, src: image.src, alt: image.alt }))];
}

function promote(index: number): void {
	form.images = [form.images[index], ...form.images.filter((_, itemIndex) => itemIndex !== index)];
}

function removeImage(index: number): void {
	form.images = form.images.filter((_, itemIndex) => itemIndex !== index);
}

async function chooseDownloadFile(index: number): Promise<void> {
	const [file] = await pickMedia({ title: __('Downloadable file'), button: __('Use file'), type: '' });

	if (file) {
		form.downloads = form.downloads.map((item, itemIndex) => (itemIndex === index ? { ...item, file: file.url, name: item.name || file.title } : item));
	}
}

async function createCategory(): Promise<void> {
	const name = newCategory.value.trim();

	if (!name) {
		return;
	}

	try {
		const created = await wc.request<Category>('POST', 'products/categories', { name });

		cache.setQueryData(wooKeys.categories, [...categories.value, created]);
		form.categories = [...form.categories, created.id];
		newCategory.value = '';
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}

async function trashProduct(): Promise<void> {
	if (!(await confirm({ title: __('Move to trash?'), message: form.name, confirmLabel: __('Move to trash'), danger: true }))) {
		return;
	}

	try {
		await wc.request('DELETE', `products/${id.value}`);
		savedSnapshot.value = snapshot.value;
		variationsDirty.value = false;
		toasts.success(__('Product moved to the trash'));
		refreshQueries(cache, wooKeys.productsRoot);
		await router.push('/');
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}

const title = computed(() => (isNew.value ? __('Add product') : form.name || __('(no title)')));
const isPublished = computed(() => form.status === 'publish' && product.value?.status === 'publish');

const typeOptions = computed(() =>
	woo.data.product_types.length
		? woo.data.product_types
		: [
				{ value: 'simple', label: __('Simple product') },
				{ value: 'variable', label: __('Variable product') },
				{ value: 'grouped', label: __('Grouped product') },
				{ value: 'external', label: __('External/Affiliate product') },
			],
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

const taxStatusOptions = [
	{ value: 'taxable', label: __('Taxable') },
	{ value: 'shipping', label: __('Shipping only') },
	{ value: 'none', label: __('None') },
];

const moreActions = computed<DropdownItem[]>(() => [
	...(product.value?.permalink ? [{ id: 'view', label: form.status === 'publish' ? __('View in store') : __('Preview'), icon: 'arrow-up-right', href: product.value.permalink, newTab: true }] : []),
	{ id: 'classic', label: __('Open in classic editor'), icon: 'edit', href: classicUrl.value },
	...(!isNew.value && woo.can('delete_products') ? [{ id: 'sep', label: '', separator: true }, { id: 'trash', label: __('Move to trash'), icon: 'trash', danger: true }] : []),
]);

const lastModified = computed(() =>
	product.value?.date_modified ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(product.value.date_modified)) : '',
);
const isExtensionType = computed(() => !isNew.value && Boolean(product.value?.type) && !['simple', 'variable', 'grouped', 'external'].includes(product.value?.type ?? ''));
const excludeSelf = computed(() => (id.value ? [id.value] : []));
const typePanels = computed(() => panels.value.filter((panel) => panelShowsFor(panel, form.type)));

// The name, the descriptions and the publish box are the product itself: they move, but always show.
// ACF groups start where ACF puts them, beside the form when their position is `side`.
const layout = useScreenLayout(
	'product',
	(): LayoutCard[] => [
		{ id: 'general', label: __('General'), column: 'main', fixed: true },
		{ id: 'pricing', label: __('Pricing'), column: 'main' },
		...(shape.value.hasInventory ? [{ id: 'inventory', label: __('Inventory'), column: 'main' as const }] : []),
		...(!shape.value.isExternal && !shape.value.isGrouped ? [{ id: 'shipping', label: __('Shipping'), column: 'main' as const }] : []),
		...(!shape.value.isGrouped ? [{ id: 'attributes', label: __('Attributes'), column: 'main' as const }] : []),
		...(shape.value.isVariable ? [{ id: 'variations', label: __('Variations'), column: 'main' as const }] : []),
		{ id: 'linked', label: __('Linked products'), column: 'main' },
		{ id: 'advanced', label: __('Advanced'), column: 'main' },
		...typePanels.value.map((panel) => ({ id: `panel:${panel.id}`, label: panel.title, column: 'main' as const })),
		...acf.groups.value.filter((group) => group.position !== 'side').map((group) => ({ id: `acf:${group.key}`, label: group.title, column: 'main' as const })),
		...(seo.state.value !== 'none' ? [{ id: 'seo', label: __('Search engines'), column: 'main' as const }] : []),
		{ id: 'publish', label: __('Publish'), column: 'side', fixed: true },
		...acf.groups.value.filter((group) => group.position === 'side').map((group) => ({ id: `acf:${group.key}`, label: group.title, column: 'side' as const })),
		{ id: 'images', label: __('Images'), column: 'side' },
		{ id: 'categories', label: __('Categories'), column: 'side' },
		...(brandOptions.value.length || brandsQuery.isPending.value ? [{ id: 'brands', label: __('Brands'), column: 'side' as const }] : []),
		{ id: 'tags', label: __('Tags'), column: 'side' },
	],
	{
		// A card the save failed on shows whatever the user chose: a hidden card would leave them with a
		// message about something they cannot see.
		reveal: () => [
			...(errors.value.sale_price || errors.value.date_on_sale_to || errors.value.external_url ? ['pricing'] : []),
			...(errors.value.attributes ? ['attributes'] : []),
			...(Object.keys(acf.errors.value).length ? acf.groups.value.map((group) => `acf:${group.key}`) : []),
		],
		// Moving a card to the other column mounts it again, and the variations editor keeps its unsaved
		// edits in itself: they would be lost.
		locked: () => (variationsDirty.value ? ['variations'] : []),
	},
);
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
		<template v-if="loading">
			<Skeleton width="18rem" height="2rem" />
			<div class="fd:grid fd:gap-6 fd:@5xl:grid-cols-3">
				<div class="fd:flex fd:flex-col fd:gap-6 fd:@5xl:col-span-2"><Skeleton height="18rem" rounded="card" /><Skeleton height="14rem" rounded="card" /></div>
				<div class="fd:flex fd:flex-col fd:gap-6"><Skeleton height="12rem" rounded="card" /><Skeleton height="16rem" rounded="card" /></div>
			</div>
		</template>

		<template v-else-if="loadError">
			<PageHeader :title="__('Product')" back @back="goBack('/')" />
			<Notice tone="error" :title="__('The product could not be loaded.')">
				{{ errorMessage(loadError) }}
				<Button variant="outline" size="sm" icon="refresh-cw" class="fd:mt-3" @click="load(id)">{{ __('Try again') }}</Button>
			</Notice>
		</template>

		<template v-else-if="notFound">
			<PageHeader :title="__('Product not found')" back @back="goBack('/')" />
			<Card>
				<EmptyState icon="search" :title="__('Product not found')" :description="__('The product may have been deleted or you do not have permission to edit it.')">
					<Button icon="arrow-left" variant="outline" to="/">{{ __('Back to products') }}</Button>
				</EmptyState>
			</Card>
		</template>

		<form v-else class="fd:flex fd:flex-col fd:gap-6" novalidate @submit.prevent="save()">
			<PageHeader :title="title" back @back="goBack('/')">
				<template #actions>
					<Badge v-if="isDirty" tone="warning">{{ __('Unsaved changes') }}</Badge>
					<CardArranger :cards="layout.arranger.value" @toggle="layout.toggle" @step="layout.step" @reset="layout.reset" />
					<Dropdown :items="moreActions" :label="__('More actions')" sheet @select="$event === 'trash' && trashProduct()">
						<template #trigger="{ toggle, attrs }">
							<IconButton icon="dots-horizontal" :label="__('More actions')" variant="outline" v-bind="attrs" @click="toggle" />
						</template>
					</Dropdown>
					<Button v-if="!isPublished" variant="outline" :loading="saving && form.status !== 'publish'" @click="save(form.status === 'publish' ? 'draft' : form.status)">{{ __('Save draft') }}</Button>
					<Button icon="check" :loading="saving" @click="save('publish')">{{ isPublished ? __('Update') : __('Publish') }}</Button>
				</template>
			</PageHeader>

			<Notice v-if="isExtensionType" tone="warning" :title="__('This product type is managed by an extension')">{{ __('Some fields may only be available in the classic editor.') }}</Notice>
			<Notice v-if="woo.data.product_editor_extensions?.length" :title="__('Some extensions add fields only available in the classic editor')">
				<p>{{ woo.data.product_editor_extensions.map((extension) => extension.label).join(', ') }}</p>
				<Button class="fd:mt-2" size="sm" variant="outline" icon="edit" :href="classicUrl">{{ __('Open in classic editor') }}</Button>
			</Notice>

			<CardColumns :columns="layout.columns.value" :labels="layout.labels.value" :hidden="layout.hidden.value" :locked="layout.locked.value" @arrange="layout.arrange">
				<template #general>
					<Card :title="__('General')">
						<div class="fd:flex fd:flex-col fd:gap-5 fd:@container">
							<div class="fd:grid fd:gap-5 fd:@xl:grid-cols-2">
								<div :class="isNew ? 'fd:@xl:col-span-2' : ''">
									<FormField :label="__('Product name')" :error="errors.name" required><Input v-model="form.name" /></FormField>
								</div>
								<FormField v-if="!isNew" :label="__('Slug')" :hint="product?.permalink"><Input v-model="form.slug" /></FormField>
							</div>
							<Tabs
								v-model="descriptionTab"
								:tabs="[
									{ value: 'description', label: __('Description') },
									{ value: 'short', label: __('Short description') },
								]"
								:label="__('Descriptions')"
							>
								<RichText v-if="descriptionTab === 'description'" key="description" v-model="form.description" :aria-label="__('Description')" :placeholder="__('Describe the product in detail…')" min-height="16rem" />
								<RichText v-else key="short" v-model="form.short_description" :aria-label="__('Short description')" :placeholder="__('A short summary shown next to the product image…')" min-height="8rem" />
							</Tabs>
						</div>
					</Card>
				</template>

				<template #pricing>
					<Card :title="__('Pricing')">
						<div class="fd:flex fd:flex-col fd:gap-5">
							<div class="fd:@xl:max-w-xs"><FormField :label="__('Product type')"><Select v-model="form.type" :options="typeOptions" /></FormField></div>
							<template v-if="shape.hasPrice">
								<div class="fd:grid fd:gap-4 fd:@xl:grid-cols-2">
									<FormField :label="`${__('Regular price')} (${woo.currency.symbol})`"><Input v-model="form.regular_price" inputmode="decimal" /></FormField>
									<FormField :label="`${__('Sale price')} (${woo.currency.symbol})`" :error="errors.sale_price"><Input v-model="form.sale_price" inputmode="decimal" /></FormField>
								</div>
								<div v-if="woo.has('cost_of_goods_sold')" class="fd:@xl:max-w-xs">
									<FormField :label="`${__('Cost of goods')} (${woo.currency.symbol})`" :hint="__('What one unit costs the store; analytics use it for the margin.')">
										<Input v-model="form.cost" inputmode="decimal" />
									</FormField>
								</div>
								<FormField :label="__('Schedule sale')" inline><Switch v-model="form.schedule_sale" /></FormField>
								<div v-if="form.schedule_sale" class="fd:grid fd:gap-4 fd:@xl:grid-cols-2">
									<FormField :label="__('Sale starts')"><DatePicker v-model="form.date_on_sale_from" :max="form.date_on_sale_to || undefined" /></FormField>
									<FormField :label="__('Sale ends')" :error="errors.date_on_sale_to"><DatePicker v-model="form.date_on_sale_to" :min="form.date_on_sale_from || undefined" /></FormField>
								</div>
							</template>
							<p v-else-if="shape.isVariable" class="fd:text-theme-sm fd:text-ui-muted">{{ __('Prices are set on each variation.') }}</p>
							<p v-else class="fd:text-theme-sm fd:text-ui-muted">{{ __('Grouped products take their prices from the child products.') }}</p>
							<div v-if="shape.isExternal" class="fd:grid fd:gap-4 fd:@xl:grid-cols-2">
								<FormField :label="__('Product URL')" :error="errors.external_url"><Input v-model="form.external_url" type="url" :placeholder="URL_PLACEHOLDER" /></FormField>
								<FormField :label="__('Button text')"><Input v-model="form.button_text" :placeholder="__('Buy product')" /></FormField>
							</div>
							<div v-if="woo.data.taxes_enabled" class="fd:grid fd:gap-4 fd:@xl:grid-cols-2">
								<FormField :label="__('Tax status')"><Select v-model="form.tax_status" :options="taxStatusOptions" /></FormField>
								<FormField :label="__('Tax class')"><Select v-model="form.tax_class" :options="woo.data.tax_classes ?? []" /></FormField>
							</div>
						</div>
					</Card>
				</template>

				<template #inventory>
					<Card v-if="shape.hasInventory" :title="__('Inventory')">
						<div class="fd:flex fd:flex-col fd:gap-5">
							<div class="fd:grid fd:gap-4 fd:@xl:grid-cols-2">
								<FormField :label="__('SKU')" :hint="__('Stock keeping unit, unique per product.')"><Input v-model="form.sku" /></FormField>
								<FormField :label="__('GTIN, UPC, EAN or ISBN')" :hint="__('The product’s global barcode number.')"><Input v-model="form.global_unique_id" inputmode="numeric" /></FormField>
							</div>
							<FormField :label="shape.isVariable ? __('Track stock at product level') : __('Track stock quantity')" inline><Switch v-model="form.manage_stock" /></FormField>
							<div v-if="form.manage_stock" class="fd:grid fd:gap-4 fd:@xl:grid-cols-3">
								<FormField :label="__('Quantity')"><Input v-model="form.stock_quantity" type="number" step="1" /></FormField>
								<FormField :label="__('Backorders')"><Select v-model="form.backorders" :options="backorderOptions" /></FormField>
								<FormField :label="__('Low stock threshold')"><Input v-model="form.low_stock_amount" type="number" min="0" step="1" :placeholder="String(woo.data.low_stock_amount)" /></FormField>
							</div>
							<div v-else-if="!shape.isVariable" class="fd:@xl:max-w-xs"><FormField :label="__('Stock status')"><Select v-model="form.stock_status" :options="woo.stockStatuses" /></FormField></div>
							<Checkbox v-model="form.sold_individually" :label="__('Limit purchases to 1 item per order')" />
						</div>
					</Card>
				</template>

				<template #shipping>
					<Card v-if="!shape.isExternal && !shape.isGrouped" :title="__('Shipping')">
						<div class="fd:flex fd:flex-col fd:gap-5">
							<div class="fd:grid fd:gap-3 fd:@xl:grid-cols-2">
								<FormField :label="__('Virtual product (no shipping)')" inline><Switch v-model="form.virtual" /></FormField>
								<FormField :label="__('Downloadable')" inline><Switch v-model="form.downloadable" /></FormField>
							</div>
							<Notice v-if="form.downloadable && shape.isVariable">{{ __('Downloadable files of variable products are managed in the classic editor.') }}</Notice>
							<div v-if="shape.hasDownloads" class="fd:flex fd:flex-col fd:gap-4 fd:rounded-xl fd:border fd:border-ui-border fd:p-4">
								<h4 class="fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ __('Downloadable files') }}</h4>
								<div v-for="(file, index) in form.downloads" :key="index" class="fd:grid fd:items-end fd:gap-3 fd:@xl:grid-cols-[1fr_2fr_auto]">
									<FormField :label="__('File name')"><Input v-model="file.name" /></FormField>
									<FormField :label="__('File URL')"><Input v-model="file.file" type="url" :placeholder="URL_PLACEHOLDER" /></FormField>
									<div class="fd:flex fd:gap-1">
										<IconButton icon="paperclip" :label="__('Choose file')" variant="outline" @click="chooseDownloadFile(index)" />
										<IconButton icon="trash" :label="__('Remove file')" @click="form.downloads = form.downloads.filter((_, itemIndex) => itemIndex !== index)" />
									</div>
								</div>
								<div><Button size="sm" variant="outline" icon="plus" @click="form.downloads = [...form.downloads, { id: '', name: '', file: '' }]">{{ __('Add file') }}</Button></div>
								<div class="fd:grid fd:gap-4 fd:@xl:grid-cols-2">
									<FormField :label="__('Download limit')"><Input v-model="form.download_limit" type="number" min="0" step="1" :placeholder="__('Unlimited')" /></FormField>
									<FormField :label="__('Download expiry (days)')"><Input v-model="form.download_expiry" type="number" min="0" step="1" :placeholder="__('Never')" /></FormField>
								</div>
							</div>
							<template v-if="shape.hasShipping">
								<div class="fd:grid fd:grid-cols-2 fd:gap-4 fd:@xl:grid-cols-4">
									<FormField :label="`${__('Weight')} (${woo.data.weight_unit})`"><Input v-model="form.weight" inputmode="decimal" /></FormField>
									<FormField :label="`${__('Length')} (${woo.data.dimension_unit})`"><Input v-model="form.length" inputmode="decimal" /></FormField>
									<FormField :label="`${__('Width')} (${woo.data.dimension_unit})`"><Input v-model="form.width" inputmode="decimal" /></FormField>
									<FormField :label="`${__('Height')} (${woo.data.dimension_unit})`"><Input v-model="form.height" inputmode="decimal" /></FormField>
								</div>
								<div class="fd:@xl:max-w-xs">
									<FormField :label="__('Shipping class')">
										<Select v-model="form.shipping_class" :options="[{ value: '', label: __('No shipping class') }, ...(shippingClassesQuery.data.value ?? [])]" />
									</FormField>
								</div>
							</template>
						</div>
					</Card>
				</template>

				<template #attributes>
					<Card v-if="!shape.isGrouped" :title="__('Attributes')">
						<Notice v-if="errors.attributes" tone="error" :title="errors.attributes" class="fd:mb-4" />
						<ProductAttributes v-model="form.attributes" :is-variable="shape.isVariable" />
					</Card>
				</template>

				<template #variations>
					<Card v-if="shape.isVariable" :title="__('Variations')">
						<Notice v-if="isNew || product?.type !== 'variable'">{{ __('Save the product to start adding variations.') }}</Notice>
						<template v-else>
							<Notice v-if="attributesDirty" tone="warning" class="fd:mb-4">{{ __('Save the product to use the attribute changes in the variations.') }}</Notice>
							<ProductVariationsEditor ref="variationsEditor" :product-id="product.id" :attributes="product.attributes ?? []" @dirty-change="variationsDirty = $event" />
						</template>
					</Card>
				</template>

				<template #linked>
					<Card :title="__('Linked products')">
						<div class="fd:flex fd:flex-col fd:gap-5">
							<FormField v-if="shape.isGrouped" :label="__('Grouped products')" group>
								<ProductPicker v-model="form.grouped_products" :label="__('Search products to group')" :exclude="excludeSelf" :types="['simple', 'variable', 'external']" />
							</FormField>
							<FormField :label="__('Upsells')" :hint="__('Products recommended instead of this one, usually more profitable or better quality.')" group>
								<ProductPicker v-model="form.upsell_ids" :label="__('Search upsells')" :exclude="excludeSelf" />
							</FormField>
							<FormField :label="__('Cross-sells')" :hint="__('Products promoted in the cart based on this product.')" group>
								<ProductPicker v-model="form.cross_sell_ids" :label="__('Search cross-sells')" :exclude="excludeSelf" />
							</FormField>
						</div>
					</Card>
				</template>

				<template #advanced>
					<Card :title="__('Advanced')">
						<div class="fd:flex fd:flex-col fd:gap-5">
							<FormField :label="__('Purchase note')" :hint="__('Sent to the customer after purchase.')"><Textarea v-model="form.purchase_note" :rows="3" /></FormField>
							<div class="fd:@xl:max-w-xs">
								<FormField :label="__('Menu order')">
									<Input :model-value="String(form.menu_order)" type="number" step="1" @update:model-value="form.menu_order = Number($event) || 0" />
								</FormField>
							</div>
							<Checkbox v-model="form.reviews_allowed" :label="__('Enable reviews')" />
							<fieldset class="fd:flex fd:flex-col fd:gap-3">
								<legend class="fd:mb-1 fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ __('Custom fields') }}</legend>
								<div v-for="(field, index) in form.custom_fields" :key="field.id ?? `new-${index}`" class="fd:grid fd:items-end fd:gap-3 fd:@xl:grid-cols-[1fr_2fr_auto]">
									<FormField :label="__('Name')"><Input v-model="field.key" /></FormField>
									<FormField :label="__('Value')"><Input v-model="field.value" /></FormField>
									<IconButton icon="trash" :label="sprintf(__('Remove the custom field %s'), field.key || String(index + 1))" @click="form.custom_fields.splice(index, 1)" />
								</div>
								<div><Button size="sm" variant="outline" icon="plus" @click="form.custom_fields.push({ key: '', value: '' })">{{ __('Add custom field') }}</Button></div>
							</fieldset>
						</div>
					</Card>
				</template>

				<template v-for="panel in typePanels" :key="panel.id" #[`panel:${panel.id}`]>
					<ProductDataPanels v-model="form.panels" :panels="[panel]" :type="form.type" :classic-url="classicUrl" />
				</template>

				<template #seo>
					<Card :title="__('Search engines')" data-testid="product-seo">
						<SeoFields :seo="seo" :classic-url="classicUrl" />
					</Card>
				</template>

				<template v-for="group in acf.groups.value" :key="group.key" #[`acf:${group.key}`]>
					<Card :title="group.title" data-testid="product-acf">
						<div class="fd:flex fd:flex-col fd:gap-4">
							<AcfSections v-model="acf.draft.value" :groups="[group]" :errors="acf.errors.value" :titles="false" />
						</div>
					</Card>
				</template>

				<template #publish>
					<Card :title="__('Publish')">
						<div class="fd:flex fd:flex-col fd:gap-4">
							<FormField :label="__('Status')"><Select v-model="form.status" :options="statusOptions" /></FormField>
							<FormField :label="__('Catalog visibility')"><Select v-model="form.catalog_visibility" :options="visibilityOptions" /></FormField>
							<FormField :label="__('Featured product')" inline><Switch v-model="form.featured" /></FormField>
							<p v-if="lastModified" class="fd:text-theme-xs fd:text-ui-muted">{{ sprintf(__('Last modified: %s'), lastModified) }}</p>
						</div>
					</Card>
				</template>

				<template #images>
					<Card :title="__('Images')">
						<button
							v-if="!featuredImage"
							type="button"
							class="fd:flex fd:aspect-square fd:w-full fd:flex-col fd:items-center fd:justify-center fd:gap-2 fd:rounded-xl fd:border fd:border-dashed fd:border-ui-border fd:bg-ui-surface-muted fd:text-theme-sm fd:text-ui-muted fd:transition-colors fd:hover:border-ui-primary fd:hover:text-ui-primary"
							@click="chooseFeatured"
						>
							<Icon icon="image" :size="32" />
							{{ __('Set product image') }}
						</button>
						<div v-else class="fd:flex fd:flex-col fd:gap-2">
							<img :src="featuredImage.src" :alt="featuredImage.alt" class="fd:aspect-square fd:w-full fd:rounded-xl fd:border fd:border-ui-border fd:object-cover" />
							<div class="fd:flex fd:justify-end fd:gap-2">
								<Button size="sm" variant="outline" @click="chooseFeatured">{{ __('Replace') }}</Button>
								<IconButton icon="trash" :label="__('Remove product image')" @click="removeImage(0)" />
							</div>
						</div>
						<h4 class="fd:mb-2 fd:mt-4 fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ __('Gallery') }}</h4>
						<ul class="fd:grid fd:grid-cols-3 fd:gap-2" :aria-label="__('Gallery')">
							<li v-for="(image, index) in gallery" :key="image.id" class="fd:flex fd:flex-col fd:gap-1">
								<img :src="image.src" :alt="image.alt" class="fd:aspect-square fd:w-full fd:rounded-lg fd:border fd:border-ui-border fd:object-cover" />
								<div class="fd:flex fd:justify-center">
									<IconButton icon="star" :label="__('Use as product image')" size="sm" @click="promote(index + 1)" />
									<IconButton icon="x" :label="__('Remove image')" size="sm" @click="removeImage(index + 1)" />
								</div>
							</li>
							<li>
								<button
									type="button"
									class="fd:flex fd:aspect-square fd:w-full fd:items-center fd:justify-center fd:rounded-lg fd:border fd:border-dashed fd:border-ui-border fd:text-ui-muted fd:transition-colors fd:hover:border-ui-primary fd:hover:text-ui-primary"
									:aria-label="__('Add gallery images')"
									@click="addGallery"
								>
									<Icon icon="plus" :size="24" />
								</button>
							</li>
						</ul>
					</Card>
				</template>

				<template #categories>
					<Card :title="__('Categories')">
						<CategoryChecklist v-model="form.categories" :categories="categories" :label="__('Categories')" />
						<div class="fd:mt-3 fd:flex fd:gap-2">
							<div class="fd:min-w-0 fd:flex-1">
								<Input v-model="newCategory" :placeholder="__('New category')" :aria-label="__('New category')" @keydown.enter.prevent="createCategory" />
							</div>
							<IconButton icon="plus" :label="__('Add category')" variant="outline" @click="createCategory" />
						</div>
					</Card>
				</template>

				<template #brands>
					<Card v-if="brandOptions.length || brandsQuery.isPending.value" :title="__('Brands')">
						<FormField :label="__('Brands')">
							<EntityPicker
								:model-value="form.brands.map(String)"
								:options="brandOptions"
								:placeholder="__('Add a brand…')"
								@update:model-value="form.brands = $event.map(Number)"
							/>
						</FormField>
					</Card>
				</template>

				<template #tags>
					<Card :title="__('Tags')">
						<FormField :label="__('Tags')" :hint="__('Separate tags with commas.')"><Input v-model="form.tags" /></FormField>
					</Card>
				</template>

				<!-- The fields of a type the panel does not draw: named, with the way to the editor that has them. -->
				<template #main-end>
					<AcfSections v-if="acf.undrawn.value.length" v-model="acf.draft.value" :groups="[]" :undrawn="acf.undrawn.value" :classic-url="classicUrl" />
				</template>
			</CardColumns>
		</form>
	</div>
</template>
