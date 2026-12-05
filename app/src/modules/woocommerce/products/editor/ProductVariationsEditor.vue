<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useMediaPicker } from '@/composables/useMediaPicker';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { __, _n, sprintf } from '@/core/i18n';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Notice from '@/ui/Notice.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Switch from '@/ui/Switch.vue';
import { missingCombos, sameAttribute, type ParentAttribute } from '@/shared/woo/variationCombos';
import type { ProductImage, Variation, VariationAttribute } from '@/shared/woo/types';
import Thumb from '../../components/Thumb.vue';
import { fetchAll, useWooApi } from '../../api';
import { useWooStore } from '../../store';
import { downloadsPayload, type DownloadFile } from './productForm';

/**
 * The variations of a variable product: generated from the attributes or added one by one, edited
 * in place and saved in one batch with the product.
 */

const MAX_GENERATED = 100;

/** A literal `https://` attribute trips the template type checker; a binding does not. */
const URL_PLACEHOLDER = 'https://';

interface VariationForm {
	id: number;
	attributes: VariationAttribute[];
	sku: string;
	regular_price: string;
	sale_price: string;
	manage_stock: boolean;
	stock_quantity: string;
	stock_status: string;
	enabled: boolean;
	weight: string;
	description: string;
	image: ProductImage | null;
	virtual: boolean;
	downloadable: boolean;
	downloads: DownloadFile[];
	download_limit: string;
	download_expiry: string;
}

type FullVariation = Variation &
	Partial<{ weight: string; description: string; virtual: boolean; downloadable: boolean; downloads: DownloadFile[]; download_limit: number; download_expiry: number }>;

type BatchItem = FullVariation & { error?: { message?: string } };
type BatchResult = { create?: BatchItem[]; update?: BatchItem[]; delete?: BatchItem[] };

const props = defineProps<{
	productId: number;
	/** The parent's attributes as saved on the product. */
	attributes: ParentAttribute[];
}>();

const emit = defineEmits<{ dirtyChange: [dirty: boolean] }>();

const woo = useWooStore();
const { wc } = useWooApi();
const confirm = useConfirm();
const toasts = useToasts();
const pickMedia = useMediaPicker();

const variations = ref<VariationForm[]>([]);
const loading = ref(true);
const busy = ref(false);
const expanded = ref<number | null>(null);
const dirtyIds = ref(new Set<number>());
const bulkPrice = ref('');

const variationAttributes = computed(() => props.attributes.filter((attribute) => attribute.variation && attribute.options?.length));
const attributeLabel = (attribute: ParentAttribute): string => attribute.name || `#${attribute.id}`;

const limit = (value: number | undefined): string => (value === -1 || value === undefined ? '' : String(value));

const toForm = (variation: FullVariation): VariationForm => ({
	id: variation.id,
	attributes: variation.attributes ?? [],
	sku: variation.sku || '',
	regular_price: woo.localize(variation.regular_price),
	sale_price: woo.localize(variation.sale_price),
	manage_stock: variation.manage_stock === true,
	stock_quantity: variation.stock_quantity === null || variation.stock_quantity === undefined ? '' : String(variation.stock_quantity),
	stock_status: variation.stock_status || 'instock',
	enabled: variation.status !== 'private',
	weight: variation.weight || '',
	description: variation.description || '',
	image: variation.image ?? null,
	virtual: Boolean(variation.virtual),
	downloadable: Boolean(variation.downloadable),
	downloads: (variation.downloads ?? []).map((file) => ({ id: file.id || '', name: file.name || '', file: file.file || '' })),
	download_limit: limit(variation.download_limit),
	download_expiry: limit(variation.download_expiry),
});

async function load(): Promise<void> {
	loading.value = true;

	try {
		variations.value = (await fetchAll<FullVariation>(wc, `products/${props.productId}/variations`)).map(toForm);
		dirtyIds.value = new Set();
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		loading.value = false;
	}
}

watch(() => props.productId, load, { immediate: true });
watch(
	() => dirtyIds.value.size > 0,
	(dirty) => emit('dirtyChange', dirty),
);

function patch(id: number, changes: Partial<VariationForm>): void {
	variations.value = variations.value.map((variation) => (variation.id === id ? { ...variation, ...changes } : variation));
	dirtyIds.value = new Set([...dirtyIds.value, id]);
}

const attributeValue = (variation: VariationForm, attribute: ParentAttribute): string => variation.attributes.find((item) => sameAttribute(item, attribute))?.option || '';

function setAttributeValue(variation: VariationForm, attribute: ParentAttribute, option: string): void {
	const others = variation.attributes.filter((item) => !sameAttribute(item, attribute));

	patch(variation.id, { attributes: option ? [...others, { id: attribute.id ?? 0, name: attribute.name, option }] : others });
}

const variationTitle = (variation: VariationForm): string =>
	variationAttributes.value.map((attribute) => attributeValue(variation, attribute) || sprintf(__('Any %s'), attributeLabel(attribute))).join(' · ') ||
	sprintf(__('Variation #%s'), variation.id);

function toPayload(variation: VariationForm): Record<string, unknown> {
	const payload: Record<string, unknown> = {
		id: variation.id,
		attributes: variation.attributes,
		sku: variation.sku.trim(),
		regular_price: woo.toDecimal(variation.regular_price),
		sale_price: woo.toDecimal(variation.sale_price),
		manage_stock: variation.manage_stock,
		status: variation.enabled ? 'publish' : 'private',
		weight: String(variation.weight || ''),
		description: variation.description,
		virtual: variation.virtual,
		downloadable: variation.downloadable,
	};

	if (variation.image?.id) {
		payload.image = { id: variation.image.id };
	}

	if (variation.downloadable) {
		payload.downloads = downloadsPayload(variation.downloads);
		payload.download_limit = variation.download_limit === '' ? -1 : Number(variation.download_limit);
		payload.download_expiry = variation.download_expiry === '' ? -1 : Number(variation.download_expiry);
	}

	if (variation.manage_stock) {
		payload.stock_quantity = variation.stock_quantity === '' ? null : Number(variation.stock_quantity);
	} else {
		payload.stock_status = variation.stock_status;
	}

	return payload;
}

/** One batch request; the items that failed inside it are reported, the rest go through. */
async function runBatch(data: Record<string, unknown>): Promise<BatchResult | null> {
	try {
		const result = await wc.request<BatchResult>('POST', `products/${props.productId}/variations/batch`, data);
		const failures = (['create', 'update', 'delete'] as const).flatMap((key) => (result?.[key] ?? []).filter((item) => item.error));

		if (failures.length) {
			toasts.error(failures[0].error?.message || '', { title: __('Some variations could not be saved') });
		}

		return result ?? null;
	} catch (error) {
		toasts.error(errorMessage(error));

		return null;
	}
}

/**
 * Save the changed variations. Called by the product editor before it saves the product.
 *
 * @returns False when the request failed.
 */
async function save(): Promise<boolean> {
	if (!dirtyIds.value.size) {
		return true;
	}

	const result = await runBatch({ update: variations.value.filter((variation) => dirtyIds.value.has(variation.id)).map(toPayload) });

	if (!result) {
		return false;
	}

	const saved = (result.update ?? []).filter((item) => !item.error);

	variations.value = variations.value.map((variation) => {
		const updated = saved.find((item) => item.id === variation.id);

		return updated ? toForm(updated) : variation;
	});
	dirtyIds.value = new Set();

	return true;
}

defineExpose({ save, reload: load });

async function generate(): Promise<void> {
	const missing = missingCombos(variationAttributes.value, variations.value);

	if (!missing.length) {
		toasts.show('info', __('All variations already exist'));
		return;
	}

	if (missing.length > MAX_GENERATED) {
		toasts.show('warning', sprintf(__('Only the first %d variations will be created.'), MAX_GENERATED));
	}

	busy.value = true;

	if (await save()) {
		const result = await runBatch({ create: missing.slice(0, MAX_GENERATED).map((combo) => ({ attributes: combo })) });
		const created = (result?.create ?? []).filter((item) => !item.error);

		if (created.length) {
			variations.value = [...variations.value, ...created.map(toForm)];
			toasts.success(__('Set their prices to make them purchasable.'), { title: sprintf(_n('%d variation created', '%d variations created', created.length), created.length) });
		}
	}

	busy.value = false;
}

async function addVariation(): Promise<void> {
	busy.value = true;

	const result = await runBatch({ create: [{ attributes: [] }] });
	const created = (result?.create ?? []).filter((item) => !item.error);

	if (created.length) {
		variations.value = [...variations.value, ...created.map(toForm)];
		expanded.value = created[0].id;
	}

	busy.value = false;
}

async function removeVariation(variation: VariationForm): Promise<void> {
	if (!(await confirm({ title: __('Delete variation?'), message: variationTitle(variation), confirmLabel: __('Delete'), danger: true }))) {
		return;
	}

	if (await runBatch({ delete: [variation.id] })) {
		variations.value = variations.value.filter((item) => item.id !== variation.id);
		dirtyIds.value = new Set([...dirtyIds.value].filter((id) => id !== variation.id));
	}
}

function applyBulkPrice(): void {
	if (bulkPrice.value === '') {
		return;
	}

	variations.value = variations.value.map((variation) => ({ ...variation, regular_price: bulkPrice.value }));
	dirtyIds.value = new Set(variations.value.map((variation) => variation.id));
	bulkPrice.value = '';
}

async function chooseImage(variation: VariationForm): Promise<void> {
	const [image] = await pickMedia({ title: __('Variation image'), type: 'image' });

	if (image) {
		patch(variation.id, { image: { id: image.id, src: image.src } });
	}
}

async function chooseDownloadFile(variation: VariationForm, index: number): Promise<void> {
	const [file] = await pickMedia({ title: __('Downloadable file'), button: __('Use file'), type: '' });

	if (file) {
		patch(variation.id, { downloads: variation.downloads.map((item, itemIndex) => (itemIndex === index ? { ...item, file: file.url, name: item.name || file.title } : item)) });
	}
}

function setDownload(variation: VariationForm, index: number, changes: Partial<DownloadFile>): void {
	patch(variation.id, { downloads: variation.downloads.map((file, fileIndex) => (fileIndex === index ? { ...file, ...changes } : file)) });
}

function summary(variation: VariationForm): string {
	const parts = [variation.regular_price ? woo.price(woo.toDecimal(variation.sale_price || variation.regular_price)) : __('No price')];

	if (variation.sku) parts.push(variation.sku);
	if (variation.manage_stock) parts.push(sprintf(__('%s in stock'), variation.stock_quantity === '' ? '0' : variation.stock_quantity));

	return parts.join(' · ');
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-4 fd:@container">
		<Notice v-if="!variationAttributes.length" :title="__('No attributes used for variations')">
			{{ __('Add attributes, mark them as “Used for variations” and save the product.') }}
		</Notice>

		<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-2">
			<Button variant="outline" icon="sparkles" :loading="busy" :disabled="!variationAttributes.length" @click="generate">{{ __('Generate variations') }}</Button>
			<Button variant="outline" icon="plus" :disabled="busy" @click="addVariation">{{ __('Add manually') }}</Button>
			<form v-if="variations.length" class="fd:flex fd:w-full fd:items-center fd:gap-2 fd:@2xl:ms-auto fd:@2xl:w-auto" @submit.prevent="applyBulkPrice">
				<div class="fd:min-w-0 fd:flex-1 fd:@2xl:w-40">
					<Input v-model="bulkPrice" inputmode="decimal" :placeholder="sprintf(__('Price for all (%s)'), woo.currency.symbol)" :aria-label="__('Regular price for all variations')" />
				</div>
				<Button type="submit" variant="outline" :disabled="bulkPrice === ''">{{ __('Apply') }}</Button>
			</form>
		</div>

		<Skeleton v-if="loading" :lines="3" height="4rem" />
		<EmptyState v-else-if="!variations.length" icon="layers" :title="__('No variations yet')" :description="__('Generate variations from the attributes or add them one by one.')" />
		<ul v-else class="fd:divide-y fd:divide-ui-border fd:overflow-hidden fd:rounded-xl fd:border fd:border-ui-border" :aria-label="__('Variations')">
			<li v-for="variation in variations" :key="variation.id">
				<div class="fd:flex fd:items-center fd:gap-3 fd:px-3 fd:py-3">
					<button type="button" class="fd:shrink-0 fd:rounded-lg fd:focus-visible:outline-2 fd:focus-visible:outline-ui-primary" :aria-label="sprintf(__('Choose the image of %s'), variationTitle(variation))" @click="chooseImage(variation)">
						<Thumb :src="variation.image?.src" size="fd:size-11" />
					</button>
					<button
						type="button"
						class="fd:min-h-11 fd:min-w-0 fd:flex-1 fd:text-left"
						:aria-expanded="expanded === variation.id"
						:aria-controls="`fd-variation-${variation.id}`"
						@click="expanded = expanded === variation.id ? null : variation.id"
					>
						<span class="fd:flex fd:items-center fd:gap-2 fd:truncate fd:font-medium fd:text-ui-text">
							{{ variationTitle(variation) }}
							<span v-if="dirtyIds.has(variation.id)" class="fd:size-1.5 fd:shrink-0 fd:rounded-full fd:bg-ui-warning" :title="__('Unsaved changes')" />
						</span>
						<span :class="['fd:block fd:truncate fd:text-theme-xs', variation.regular_price ? 'fd:text-ui-muted' : 'fd:text-ui-warning']">{{ summary(variation) }}</span>
					</button>
					<Badge v-if="!variation.enabled">{{ __('Disabled') }}</Badge>
					<IconButton icon="trash" :label="sprintf(__('Delete %s'), variationTitle(variation))" @click="removeVariation(variation)" />
				</div>

				<div v-if="expanded === variation.id" :id="`fd-variation-${variation.id}`" class="fd:grid fd:gap-4 fd:border-t fd:border-ui-border fd:bg-ui-surface-muted/50 fd:p-4 fd:@xl:grid-cols-2 fd:@4xl:grid-cols-3">
					<FormField v-for="attribute in variationAttributes" :key="attribute.id || attribute.name" :label="attributeLabel(attribute)">
						<Select
							:model-value="attributeValue(variation, attribute)"
							:options="[{ value: '', label: sprintf(__('Any %s'), attributeLabel(attribute)) }, ...attribute.options.map((option) => ({ value: option, label: option }))]"
							@update:model-value="setAttributeValue(variation, attribute, $event)"
						/>
					</FormField>
					<FormField :label="__('SKU')"><Input :model-value="variation.sku" @update:model-value="patch(variation.id, { sku: String($event) })" /></FormField>
					<FormField :label="`${__('Regular price')} (${woo.currency.symbol})`">
						<Input :model-value="variation.regular_price" inputmode="decimal" @update:model-value="patch(variation.id, { regular_price: String($event) })" />
					</FormField>
					<FormField :label="`${__('Sale price')} (${woo.currency.symbol})`">
						<Input :model-value="variation.sale_price" inputmode="decimal" @update:model-value="patch(variation.id, { sale_price: String($event) })" />
					</FormField>
					<FormField :label="`${__('Weight')} (${woo.data.weight_unit})`">
						<Input :model-value="variation.weight" inputmode="decimal" @update:model-value="patch(variation.id, { weight: String($event) })" />
					</FormField>
					<FormField v-if="variation.manage_stock" :label="__('Stock quantity')">
						<Input :model-value="variation.stock_quantity" type="number" step="1" @update:model-value="patch(variation.id, { stock_quantity: String($event) })" />
					</FormField>
					<FormField v-else :label="__('Stock status')">
						<Select :model-value="variation.stock_status" :options="woo.stockStatuses" @update:model-value="patch(variation.id, { stock_status: $event })" />
					</FormField>
					<div class="fd:@xl:col-span-2 fd:@4xl:col-span-3">
						<FormField :label="__('Description')"><Input :model-value="variation.description" @update:model-value="patch(variation.id, { description: String($event) })" /></FormField>
					</div>
					<div class="fd:grid fd:gap-3 fd:@xl:col-span-2 fd:@xl:grid-cols-2 fd:@4xl:col-span-3 fd:@4xl:grid-cols-4">
						<FormField :label="__('Enabled')" inline><Switch :model-value="variation.enabled" @update:model-value="patch(variation.id, { enabled: $event })" /></FormField>
						<FormField :label="__('Track stock')" inline><Switch :model-value="variation.manage_stock" @update:model-value="patch(variation.id, { manage_stock: $event })" /></FormField>
						<FormField :label="__('Virtual')" inline><Switch :model-value="variation.virtual" @update:model-value="patch(variation.id, { virtual: $event })" /></FormField>
						<FormField :label="__('Downloadable')" inline><Switch :model-value="variation.downloadable" @update:model-value="patch(variation.id, { downloadable: $event })" /></FormField>
					</div>

					<div v-if="variation.downloadable" class="fd:flex fd:flex-col fd:gap-3 fd:rounded-xl fd:border fd:border-ui-border fd:p-4 fd:@xl:col-span-2 fd:@4xl:col-span-3">
						<h4 class="fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ __('Downloadable files') }}</h4>
						<div v-for="(file, fileIndex) in variation.downloads" :key="fileIndex" class="fd:grid fd:items-end fd:gap-3 fd:@xl:grid-cols-[1fr_2fr_auto]">
							<FormField :label="__('File name')"><Input :model-value="file.name" @update:model-value="setDownload(variation, fileIndex, { name: String($event) })" /></FormField>
							<FormField :label="__('File URL')">
								<Input :model-value="file.file" type="url" :placeholder="URL_PLACEHOLDER" @update:model-value="setDownload(variation, fileIndex, { file: String($event) })" />
							</FormField>
							<div class="fd:flex fd:gap-1">
								<IconButton icon="paperclip" :label="__('Choose file')" variant="outline" @click="chooseDownloadFile(variation, fileIndex)" />
								<IconButton
									icon="trash"
									:label="__('Remove file')"
									@click="patch(variation.id, { downloads: variation.downloads.filter((_, itemIndex) => itemIndex !== fileIndex) })"
								/>
							</div>
						</div>
						<div class="fd:flex fd:flex-wrap fd:items-end fd:gap-3">
							<Button size="sm" variant="outline" icon="plus" @click="patch(variation.id, { downloads: [...variation.downloads, { id: '', name: '', file: '' }] })">{{ __('Add file') }}</Button>
							<FormField :label="__('Download limit')">
								<Input :model-value="variation.download_limit" type="number" min="0" step="1" :placeholder="__('Unlimited')" @update:model-value="patch(variation.id, { download_limit: String($event) })" />
							</FormField>
							<FormField :label="__('Download expiry (days)')">
								<Input :model-value="variation.download_expiry" type="number" min="0" step="1" :placeholder="__('Never')" @update:model-value="patch(variation.id, { download_expiry: String($event) })" />
							</FormField>
						</div>
					</div>
				</div>
			</li>
		</ul>
	</div>
</template>
