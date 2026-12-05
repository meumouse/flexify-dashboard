<script setup lang="ts">
import { computed, ref } from 'vue';
import { postAdminAjaxForm } from '@/core/api/ajax';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import ActionBar from '@/ui/ActionBar.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import EntityPicker from '@/ui/EntityPicker.vue';
import FormField from '@/ui/FormField.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Progress from '@/ui/Progress.vue';
import { useCategories } from '../queries';
import { useGoBack } from '../shared/routeFilters';
import { useWooStore } from '../store';
import { categoryOptions } from './productFormat';

/**
 * Export products to a CSV file through WooCommerce's own exporter, in the batches it runs: the file
 * is WooCommerce's, with the columns its importer reads back.
 */

interface ExportStep {
	step: number | 'done';
	percentage: number;
	url?: string;
	columns?: Record<string, string>;
}

const woo = useWooStore();
const goBack = useGoBack();
const categoriesQuery = useCategories();

const types = ref<string[]>([]);
const categories = ref<string[]>([]);
const meta = ref(false);
const percentage = ref(0);
const running = ref(false);
const error = ref('');
const fileUrl = ref('');

const typeOptions = computed(() => [...woo.data.product_types, { value: 'variation', label: __('Variations') }]);
const categoryChoices = computed(() => categoryOptions(categoriesQuery.data.value ?? []).map((option) => ({ ...option, value: String(option.value) })));
const slugs = computed(() => new Map((categoriesQuery.data.value ?? []).map((category) => [String(category.id), category.slug])));

async function run(): Promise<void> {
	const transfer = woo.data.transfer;

	if (!transfer) {
		return;
	}

	running.value = true;
	error.value = '';
	fileUrl.value = '';
	percentage.value = 0;

	const filename = `wc-product-export-${new Date().toISOString().slice(0, 10)}.csv`;
	let step: number | 'done' = 1;
	let columns: Record<string, string> | undefined;

	try {
		while (step !== 'done') {
			const result: ExportStep = await postAdminAjaxForm<ExportStep>(transfer.ajax_url, {
				action: 'woocommerce_do_ajax_product_export',
				security: transfer.export,
				step,
				filename,
				export_meta: meta.value ? 1 : undefined,
				export_types: types.value.length ? types.value : undefined,
				export_category: categories.value.length ? categories.value.map((id) => slugs.value.get(id) ?? id) : undefined,
				// The column names of the first batch, so later batches keep the same header.
				columns,
			});

			percentage.value = result.percentage;
			columns = result.columns ?? columns;
			step = result.step;

			if (result.url) {
				fileUrl.value = result.url;
			}
		}

		// The download link answers with the file itself.
		window.location.assign(fileUrl.value);
	} catch (failure) {
		error.value = errorMessage(failure);
	} finally {
		running.value = false;
	}
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
		<PageHeader :title="__('Export products')" :description="__('A CSV file with the products, in the format WooCommerce imports.')" back @back="goBack('/')" />

		<Notice v-if="!woo.data.transfer" tone="warning">{{ __('You are not allowed to export products.') }}</Notice>
		<form v-else class="fd:flex fd:flex-col fd:gap-6" novalidate @submit.prevent="run">
			<Card :title="__('What to export')">
				<div class="fd:flex fd:flex-col fd:gap-5">
					<FormField :label="__('Product types')" :hint="__('Leave empty to export every type.')">
						<EntityPicker v-model="types" :options="typeOptions" :placeholder="__('Add a type…')" :disabled="running" />
					</FormField>
					<FormField :label="__('Categories')" :hint="__('Leave empty to export every category.')">
						<EntityPicker v-model="categories" :options="categoryChoices" :placeholder="__('Add a category…')" :disabled="running" />
					</FormField>
					<Checkbox v-model="meta" :label="__('Export custom meta')" :description="__('Fields that extensions keep on products.')" :disabled="running" />
				</div>
			</Card>

			<Card>
				<div class="fd:flex fd:flex-col fd:gap-4">
					<Progress v-if="running || percentage" :value="percentage" :label="sprintf(__('Exported %d%%'), percentage)" />
					<Notice v-if="error" tone="error">{{ error }}</Notice>
					<p v-if="fileUrl" class="fd:text-theme-sm fd:text-ui-muted">
						{{ __('The file is ready.') }}
						<a :href="fileUrl" class="fd:text-ui-primary fd:underline">{{ __('Download it again') }}</a>
					</p>
					<ActionBar>
						<Button type="submit" icon="arrow-in-down-square-half" :loading="running">{{ __('Generate CSV') }}</Button>
					</ActionBar>
				</div>
			</Card>
		</form>
	</div>
</template>
