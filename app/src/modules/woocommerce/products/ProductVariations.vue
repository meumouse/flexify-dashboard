<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Notice from '@/ui/Notice.vue';
import Skeleton from '@/ui/Skeleton.vue';
import type { Product, Variation } from '@/shared/woo/types';
import SidePanel from '../components/SidePanel.vue';
import Thumb from '../components/Thumb.vue';
import { useUpdateVariation, useVariations } from '../queries';
import { useWooStore } from '../store';

/**
 * The variations of a variable product, opened from the list: prices and stock of each one, saved
 * one variation at a time. The full set of fields is in the product editor.
 */
// Only a store with a plugin that adds fields here needs this form: it arrives when the panel opens.
const ExtensionFieldsCard = defineAsyncComponent(() => import('@/ui/ExtensionFieldsCard.vue'));

const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{ product: Product | null }>();

const emit = defineEmits<{ updated: [] }>();

type Draft = { regular_price: string; sale_price: string; stock_quantity: string };

const woo = useWooStore();
const toasts = useToasts();
const productId = computed(() => props.product?.id ?? 0);
const query = useVariations(productId, open);
const updateVariation = useUpdateVariation(productId);
const drafts = ref<Record<number, Draft>>({});
const savingId = ref<number | null>(null);

const variations = computed(() => query.data.value ?? []);

const toDraft = (variation: Variation): Draft => ({
	regular_price: woo.localize(variation.regular_price),
	sale_price: woo.localize(variation.sale_price),
	stock_quantity: variation.stock_quantity === null || variation.stock_quantity === undefined ? '' : String(variation.stock_quantity),
});

// Rebuilt only when the set of variations changes: a refetch must not throw away what is being typed.
watch(
	() => variations.value.map((variation) => variation.id).join(','),
	() => {
		drafts.value = Object.fromEntries(variations.value.map((variation) => [variation.id, toDraft(variation)]));
	},
	{ immediate: true },
);

const stockLabel = (status: string): string => woo.stockStatuses.find((option) => option.value === status)?.label ?? status;
const stockTone = (variation: Variation) => (variation.stock_status === 'outofstock' ? 'danger' : variation.stock_status === 'onbackorder' ? 'warning' : 'success');
const attributesLabel = (variation: Variation): string =>
	(variation.attributes ?? []).map((attribute) => `${attribute.name}: ${attribute.option || __('Any')}`).join(' · ') || `#${variation.id}`;

function isDirty(variation: Variation): boolean {
	const draft = drafts.value[variation.id];

	if (!draft) {
		return false;
	}

	const stock = variation.stock_quantity === null || variation.stock_quantity === undefined ? '' : String(variation.stock_quantity);

	return (
		woo.toDecimal(draft.regular_price) !== (variation.regular_price || '') ||
		woo.toDecimal(draft.sale_price) !== (variation.sale_price || '') ||
		(variation.manage_stock && draft.stock_quantity !== stock)
	);
}

async function save(variation: Variation): Promise<void> {
	const draft = drafts.value[variation.id];
	const data: Record<string, unknown> = { regular_price: woo.toDecimal(draft.regular_price), sale_price: woo.toDecimal(draft.sale_price) };

	if (data.sale_price !== '' && data.regular_price !== '' && Number(data.sale_price) >= Number(data.regular_price)) {
		toasts.error(__('The sale price must be lower than the regular price.'));
		return;
	}

	if (variation.manage_stock) {
		data.stock_quantity = draft.stock_quantity === '' ? null : Number(draft.stock_quantity);
	}

	savingId.value = variation.id;

	try {
		const updated = await updateVariation.mutateAsync({ id: variation.id, data });

		drafts.value = { ...drafts.value, [variation.id]: toDraft(updated) };
		toasts.success(__('Variation updated'));
		emit('updated');
		void query.refetch();
	} finally {
		savingId.value = null;
	}
}
</script>

<template>
	<SidePanel v-model:open="open" :title="product ? sprintf(__('Variations of %s'), htmlToText(product.name)) : __('Variations')" width="min(44rem, 94vw)">
		<div class="fd:mb-4 fd:flex fd:items-center fd:justify-between fd:gap-2">
			<p v-if="!query.error.value || variations.length" class="fd:text-theme-sm fd:text-ui-muted">{{ sprintf(__('%d variations'), variations.length) }}</p>
			<Button variant="ghost" size="sm" icon="refresh-cw" :disabled="query.isLoading.value" @click="query.refetch()">{{ __('Reload') }}</Button>
		</div>

		<Skeleton v-if="query.isPending.value" :lines="3" height="3rem" />
		<!-- A failed load is not a product without variations; the Reload button above tries again. -->
		<Notice v-else-if="query.error.value && !variations.length" tone="error">{{ errorMessage(query.error.value) }}</Notice>
		<p v-else-if="!variations.length" class="fd:text-theme-sm fd:text-ui-muted">{{ __('This product has no variations.') }}</p>
		<ul v-else class="fd:flex fd:flex-col fd:gap-3" :aria-label="__('Variations')">
			<li v-for="variation in variations" :key="variation.id" class="fd:rounded-xl fd:border fd:border-ui-border fd:p-3 fd:@container">
				<template v-if="drafts[variation.id]">
					<div class="fd:flex fd:items-center fd:gap-3">
						<Thumb :src="variation.image?.src" size="fd:size-10" />
						<div class="fd:min-w-0 fd:flex-1">
							<h2 class="fd:truncate fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ attributesLabel(variation) }}</h2>
							<p class="fd:text-theme-xs fd:text-ui-muted">
								<span v-if="variation.sku">{{ __('SKU') }}: {{ variation.sku }} · </span>{{ woo.price(variation.price) || '—' }}
							</p>
						</div>
						<Badge v-if="!variation.manage_stock" :tone="stockTone(variation)">{{ stockLabel(variation.stock_status) }}</Badge>
					</div>
					<div class="fd:mt-3 fd:grid fd:grid-cols-2 fd:items-end fd:gap-3 fd:@lg:grid-cols-[1fr_1fr_1fr_auto]">
						<FormField :label="`${__('Regular price')} (${woo.currency.symbol})`">
							<Input v-model="drafts[variation.id].regular_price" inputmode="decimal" />
						</FormField>
						<FormField :label="`${__('Sale price')} (${woo.currency.symbol})`">
							<Input v-model="drafts[variation.id].sale_price" inputmode="decimal" />
						</FormField>
						<FormField v-if="variation.manage_stock" :label="__('Stock quantity')">
							<Input v-model="drafts[variation.id].stock_quantity" type="number" step="1" />
						</FormField>
						<Button
							:variant="isDirty(variation) ? 'primary' : 'outline'"
							:disabled="!isDirty(variation)"
							:loading="savingId === variation.id"
							class="fd:col-span-2 fd:@lg:col-span-1"
							@click="save(variation)"
						>
							{{ __('Save') }}
						</Button>
					</div>
					<ExtensionFieldsCard :target="{ scope: 'variation', id: variation.id }" plain class="fd:mt-3 fd:border-t fd:border-ui-border fd:pt-3" />
				</template>
			</li>
		</ul>
	</SidePanel>
</template>
