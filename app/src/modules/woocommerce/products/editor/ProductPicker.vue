<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import Icon from '@/ui/icons/Icon.vue';
import Spinner from '@/ui/Spinner.vue';
import type { Product } from '@/shared/woo/types';
import SearchField from '../../components/SearchField.vue';
import Thumb from '../../components/Thumb.vue';
import { useWooApi, withQuery } from '../../api';

/**
 * Pick products by searching them: upsells, cross-sells and the products of a grouped product. The
 * chosen ones show as chips that remove them.
 */
const ids = defineModel<number[]>({ default: () => [] });

const props = withDefaults(
	defineProps<{
		/** Accessible name of the search. */
		label: string;
		/** Products that cannot be chosen (the product being edited). */
		exclude?: number[];
		/** Only these product types. */
		types?: string[];
	}>(),
	{ exclude: () => [], types: () => [] },
);

const FIELDS = 'id,name,sku,type,images';

const { wc } = useWooApi();
const search = ref('');
const results = ref<Product[]>([]);
const loading = ref(false);
/** Names of the chosen products, so the chips keep their labels between searches. */
const known = reactive<Record<number, Product>>({});
let request = 0;

const remember = (products: Product[]) => products.forEach((product) => (known[product.id] = product));

watch(
	() => ids.value.join(','),
	async () => {
		const missing = ids.value.filter((id) => !known[id]);

		if (missing.length) {
			remember(await wc.request<Product[]>('GET', withQuery('products', { include: missing.join(','), per_page: missing.length, _fields: FIELDS })).catch(() => []));
		}
	},
	{ immediate: true },
);

watch(search, async (value) => {
	const term = value.trim();
	const current = ++request;

	if (term.length < 2) {
		results.value = [];
		return;
	}

	loading.value = true;

	const items = await wc.request<Product[]>('GET', withQuery('products', { search: term, per_page: 8, status: 'any', _fields: FIELDS })).catch(() => []);

	// A slower answer to an older search must not replace the newer one.
	if (current !== request) {
		return;
	}

	remember(items);
	results.value = items.filter((product) => !props.exclude.includes(product.id) && (!props.types.length || props.types.includes(product.type)));
	loading.value = false;
});

function add(product: Product): void {
	if (!ids.value.includes(product.id)) {
		ids.value = [...ids.value, product.id];
	}

	search.value = '';
}
</script>

<template>
	<div class="flex flex-col gap-3">
		<SearchField v-model="search" :label="label" :placeholder="__('Search products')" :delay="250" />
		<div v-if="search.trim().length >= 2" class="rounded-xl border border-ui-border p-1">
			<div v-if="loading" class="flex justify-center py-4"><Spinner /></div>
			<p v-else-if="!results.length" class="px-3 py-3 text-center text-theme-sm text-ui-muted">{{ __('No products found.') }}</p>
			<ul v-else :aria-label="__('Search results')">
				<li v-for="product in results" :key="product.id">
					<button
						type="button"
						class="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-ui-surface-muted disabled:opacity-50"
						:disabled="ids.includes(product.id)"
						@click="add(product)"
					>
						<Thumb :src="product.images?.[0]?.src" icon="package" size="size-8" />
						<span class="min-w-0 flex-1 truncate text-theme-sm text-ui-text">{{ htmlToText(product.name) }}</span>
						<span v-if="product.sku" class="text-theme-xs text-ui-muted">{{ product.sku }}</span>
					</button>
				</li>
			</ul>
		</div>
		<ul v-if="ids.length" class="flex flex-wrap gap-2">
			<li v-for="id in ids" :key="id" class="inline-flex max-w-full items-center gap-1 rounded-full bg-ui-surface-muted py-1 ps-3 pe-1 text-theme-sm text-ui-text">
				<span class="truncate">{{ known[id] ? htmlToText(known[id].name) : `#${id}` }}</span>
				<button
					type="button"
					class="inline-flex size-8 items-center justify-center rounded-full text-ui-muted hover:text-ui-danger"
					:aria-label="sprintf(__('Remove %s'), known[id] ? htmlToText(known[id].name) : `#${id}`)"
					@click="ids = ids.filter((item) => item !== id)"
				>
					<Icon icon="x" :size="16" />
				</button>
			</li>
		</ul>
	</div>
</template>
