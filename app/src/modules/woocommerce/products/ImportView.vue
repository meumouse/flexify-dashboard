<script setup lang="ts">
import { useQueryCache } from '@pinia/colada';
import { computed, ref } from 'vue';
import { postAdminAjaxForm, uploadAdminAjax } from '@/core/api/ajax';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import ActionBar from '@/ui/ActionBar.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import DescriptionList from '@/ui/DescriptionList.vue';
import FileUpload from '@/ui/FileUpload.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Progress from '@/ui/Progress.vue';
import { wooKeys } from '../queries';
import { useGoBack } from '../shared/routeFilters';
import { useWooStore } from '../store';

/**
 * Import products from a CSV file through WooCommerce's own importer: the file is received and its
 * columns mapped the way WooCommerce's import page does (`ProductTransfer`), then WooCommerce
 * imports it in batches. Columns it cannot place are skipped; the classic importer maps those by hand.
 */

interface Prepared {
	file: string;
	delimiter: string;
	mapping: { from: string[]; to: string[] };
}

interface ImportStep {
	position: string | number;
	percentage: number;
	imported?: number;
	imported_variations?: number;
	updated?: number;
	failed?: number;
	skipped?: number;
}

const woo = useWooStore();
const cache = useQueryCache();
const goBack = useGoBack();

const file = ref<File | null>(null);
const updateExisting = ref(false);
const delimiter = ref(',');
const prepared = ref<Prepared | null>(null);
const busy = ref(false);
const error = ref('');
const percentage = ref(0);
const totals = ref({ imported: 0, updated: 0, failed: 0, skipped: 0 });
const done = ref(false);

const unmapped = computed(() => (prepared.value ? prepared.value.mapping.from.filter((_, index) => !prepared.value?.mapping.to[index]) : []));
const results = computed(() => [
	{ label: __('Imported'), value: totals.value.imported.toLocaleString() },
	{ label: __('Updated'), value: totals.value.updated.toLocaleString() },
	{ label: __('Skipped'), value: totals.value.skipped.toLocaleString() },
	{ label: __('Failed'), value: totals.value.failed.toLocaleString() },
]);

async function prepare(chosen: File): Promise<void> {
	const transfer = woo.data.transfer;

	if (!transfer) {
		return;
	}

	file.value = chosen;
	busy.value = true;
	error.value = '';
	prepared.value = null;
	done.value = false;

	try {
		prepared.value = await uploadAdminAjax<Prepared>(
			transfer.ajax_url,
			{ action: 'flexify_dashboard_product_import_prepare', _ajax_nonce: transfer.prepare, delimiter: delimiter.value },
			{ name: 'import', file: chosen },
		);
	} catch (failure) {
		error.value = errorMessage(failure);
	} finally {
		busy.value = false;
	}
}

async function run(): Promise<void> {
	const transfer = woo.data.transfer;

	if (!transfer || !prepared.value) {
		return;
	}

	busy.value = true;
	error.value = '';
	percentage.value = 0;
	totals.value = { imported: 0, updated: 0, failed: 0, skipped: 0 };

	let position: string | number = 0;

	try {
		// WooCommerce answers the position to send next; `done` closes its cleanup phase.
		while (position !== 'done') {
			const result: ImportStep = await postAdminAjaxForm<ImportStep>(transfer.ajax_url, {
				action: 'woocommerce_do_ajax_product_import',
				security: transfer.import,
				file: prepared.value.file,
				position,
				delimiter: prepared.value.delimiter,
				update_existing: updateExisting.value ? 1 : undefined,
				mapping: prepared.value.mapping,
			});

			position = result.position;
			percentage.value = result.percentage;
			totals.value = {
				imported: totals.value.imported + (result.imported ?? 0) + (result.imported_variations ?? 0),
				updated: totals.value.updated + (result.updated ?? 0),
				failed: totals.value.failed + (result.failed ?? 0),
				skipped: totals.value.skipped + (result.skipped ?? 0),
			};
		}

		done.value = true;
		refreshQueries(cache, wooKeys.productsRoot, wooKeys.summary);
	} catch (failure) {
		error.value = errorMessage(failure);
	} finally {
		busy.value = false;
	}
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
		<PageHeader :title="__('Import products')" :description="__('Create or update products from a CSV file in WooCommerce’s format.')" back @back="goBack('/')">
			<template #actions>
				<Button variant="outline" icon="arrow-up-right" :href="woo.data.urls.product_import">{{ __('Classic importer') }}</Button>
			</template>
		</PageHeader>

		<Notice v-if="!woo.data.transfer?.import" tone="warning">{{ __('You are not allowed to import products.') }}</Notice>
		<template v-else>
			<Card :title="__('File')">
				<div class="fd:flex fd:flex-col fd:gap-5">
					<FileUpload accept=".csv,.txt,text/csv" :hint="__('A CSV file, UTF-8, like the one the export makes.')" :disabled="busy" @select="prepare" />
					<p v-if="file" class="fd:text-theme-sm fd:text-ui-text">{{ file.name }}</p>
					<div class="fd:grid fd:gap-4 fd:@xl:grid-cols-2">
						<FormField :label="__('Column separator')"><Input v-model="delimiter" :maxlength="1" :disabled="busy" /></FormField>
					</div>
					<Checkbox
						v-model="updateExisting"
						:label="__('Update existing products')"
						:description="__('Products in the file that match one in the store by ID or SKU are updated; otherwise they are skipped.')"
						:disabled="busy"
					/>
				</div>
			</Card>

			<Card v-if="prepared" :title="__('Columns')">
				<p class="fd:text-theme-sm fd:text-ui-muted">
					{{ sprintf(__('%1$d of %2$d columns were recognised.'), prepared.mapping.from.length - unmapped.length, prepared.mapping.from.length) }}
				</p>
				<Notice v-if="unmapped.length" tone="warning" class="fd:mt-3">
					{{ sprintf(__('These columns will be skipped: %s.'), unmapped.join(', ')) }}
					<Link :href="woo.data.urls.product_import">{{ __('Map them in the classic importer') }}</Link>
				</Notice>
			</Card>

			<Card>
				<div class="fd:flex fd:flex-col fd:gap-4">
					<Progress v-if="busy && prepared || percentage" :value="percentage" :label="sprintf(__('Imported %d%%'), percentage)" />
					<Notice v-if="error" tone="error">{{ error }}</Notice>
					<template v-if="done">
						<Notice tone="success" :title="__('Import finished')" />
						<DescriptionList :items="results" />
					</template>
					<ActionBar>
						<Button v-if="done" variant="outline" to="/">{{ __('See the products') }}</Button>
						<Button icon="arrow-out-up-square-half" :loading="busy" :disabled="!prepared" @click="run">{{ __('Run the import') }}</Button>
					</ActionBar>
				</div>
			</Card>
		</template>
	</div>
</template>
