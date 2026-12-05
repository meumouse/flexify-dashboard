<script setup lang="ts">
import { useQuery, useQueryCache } from '@pinia/colada';
import { computed, ref, watch } from 'vue';
import { useToasts } from '@/composables/useToasts';
import { downloadText } from '@/core/download';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import ActionBar from '@/ui/ActionBar.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FileUpload from '@/ui/FileUpload.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { csvToRows, emptyRow, rateChanges, ratesToCsv, rateToRow, type TaxRate, type TaxRateRow } from '@/shared/woo/taxRates';
import { fetchAll, useWooApi } from '../../api';
import { useUnsavedChanges } from '../../shared/useUnsavedChanges';
import { useStoreSettings } from '../store';

/**
 * The rates of one tax class, edited as a list and saved in one batch: what was added, changed,
 * moved and removed. Rates match from the top; the first that fits an address wins at each priority.
 */

const settings = useStoreSettings();
const toasts = useToasts();
const cache = useQueryCache();
const { wc } = useWooApi();

const taxClass = computed(() => settings.boot.section || 'standard');
const title = computed(() => settings.boot.sections.find((section) => section.id === settings.boot.section)?.label ?? __('Tax rates'));
const key = computed(() => ['woo', 'tax-rates', taxClass.value]);

const rates = useQuery<TaxRate[]>({ key: () => key.value, query: () => fetchAll<TaxRate>(wc, 'taxes', { class: taxClass.value, orderby: 'order' }) });

const start = ref<TaxRateRow[]>([]);
const rows = ref<TaxRateRow[]>([]);
const saving = ref(false);
let nextId = -1;

watch(
	() => rates.data.value,
	(value) => {
		start.value = (value ?? []).map(rateToRow);
		rows.value = structuredClone(start.value);
	},
	{ immediate: true },
);

const changes = computed(() => rateChanges(start.value, rows.value, taxClass.value));
const dirty = computed(() => changes.value.create.length + changes.value.update.length + changes.value.delete.length > 0);

useUnsavedChanges(() => dirty.value, __('The changes made to these tax rates will be lost.'));

function discard(): void {
	rows.value = structuredClone(start.value);
}

function add(): void {
	rows.value = [...rows.value, emptyRow(nextId--)];
}

function move(index: number, step: -1 | 1): void {
	const list = [...rows.value];
	const [row] = list.splice(index, 1);

	list.splice(index + step, 0, row);
	rows.value = list;
}

async function importCsv(file: File): Promise<void> {
	const imported = csvToRows(await file.text(), nextId);

	nextId -= imported.length;
	rows.value = [...rows.value, ...imported];
	toasts.success(sprintf(__('%d rates imported. Save to keep them.'), imported.length));
}

function exportCsv(): void {
	downloadText(`tax-rates-${taxClass.value}.csv`, ratesToCsv(rows.value, taxClass.value));
}

async function save(): Promise<void> {
	saving.value = true;

	try {
		await wc.request('POST', 'taxes/batch', changes.value);
		refreshQueries(cache, key.value);
		toasts.success(__('Tax rates saved'));
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		saving.value = false;
	}
}

const label = (row: TaxRateRow, index: number) => row.name || sprintf(__('Rate %d'), index + 1);
</script>

<template>
	<form class="fd:flex fd:flex-col fd:gap-6" novalidate @submit.prevent="save">
		<Card :title="title" :description="__('Leave a field empty to match any value. Separate several postcodes or cities with a semicolon.')">
			<template #actions>
				<Button size="sm" variant="outline" icon="arrow-in-down-square-half" :disabled="!rows.length" @click="exportCsv">{{ __('Export CSV') }}</Button>
			</template>

			<Skeleton v-if="rates.isPending.value" height="10rem" />
			<EmptyState v-else-if="!rows.length" icon="receipt" :title="__('No rates in this class')" :description="__('Add a rate or import a CSV file.')" />
			<ol v-else class="fd:flex fd:flex-col fd:gap-4 fd:@container" :aria-label="__('Tax rates')">
				<li v-for="(row, index) in rows" :key="row.id" class="fd:rounded-xl fd:border fd:border-ui-border fd:p-4">
					<fieldset class="fd:grid fd:grid-cols-2 fd:gap-3 fd:@2xl:grid-cols-4 fd:@5xl:grid-cols-8">
						<legend class="fd:sr-only">{{ label(row, index) }}</legend>
						<FormField :label="__('Country code')"><Input v-model="row.country" :maxlength="2" :placeholder="__('Any')" /></FormField>
						<FormField :label="__('State code')"><Input v-model="row.state" :placeholder="__('Any')" /></FormField>
						<FormField :label="__('Postcodes')" class="fd:col-span-2"><Input v-model="row.postcodes" :placeholder="__('Any')" /></FormField>
						<FormField :label="__('Cities')" class="fd:col-span-2"><Input v-model="row.cities" :placeholder="__('Any')" /></FormField>
						<FormField :label="__('Rate %')"><Input v-model="row.rate" inputmode="decimal" /></FormField>
						<FormField :label="__('Tax name')"><Input v-model="row.name" /></FormField>
						<FormField :label="__('Priority')"><Input v-model="row.priority" type="number" min="1" step="1" /></FormField>
						<div class="fd:col-span-2 fd:flex fd:flex-wrap fd:items-end fd:gap-4 fd:@2xl:col-span-3 fd:@5xl:col-span-7">
							<Checkbox v-model="row.compound" :label="__('Compound')" :description="__('Applied on top of the other taxes.')" />
							<Checkbox v-model="row.shipping" :label="__('Shipping')" :description="__('Also charged on shipping.')" />
							<div class="fd:ms-auto fd:flex fd:gap-1">
								<IconButton icon="arrow-up" variant="ghost" :disabled="index === 0" :label="sprintf(__('Move %s up'), label(row, index))" @click="move(index, -1)" />
								<IconButton icon="arrow-down" variant="ghost" :disabled="index === rows.length - 1" :label="sprintf(__('Move %s down'), label(row, index))" @click="move(index, 1)" />
								<IconButton icon="trash" variant="ghost" :label="sprintf(__('Remove %s'), label(row, index))" @click="rows.splice(index, 1)" />
							</div>
						</div>
					</fieldset>
				</li>
			</ol>

			<div class="fd:mt-4 fd:flex fd:flex-col fd:gap-3 fd:sm:flex-row">
				<!-- Not before the rates arrive: their arrival resets the list, and a row added earlier would go with it. -->
				<Button variant="outline" icon="plus" :disabled="rates.isPending.value" @click="add">{{ __('Add rate') }}</Button>
				<FileUpload accept=".csv,text/csv" variant="bare" :label="__('Import CSV')" :disabled="rates.isPending.value" @select="importCsv">
					<span class="fd:inline-flex fd:min-h-11 fd:items-center fd:gap-2 fd:rounded-lg fd:border fd:border-ui-border fd:px-4 fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ __('Import CSV') }}</span>
				</FileUpload>
			</div>
		</Card>

		<Card>
			<ActionBar>
				<Button variant="outline" :disabled="!dirty || saving" @click="discard">{{ __('Discard changes') }}</Button>
				<Button type="submit" :loading="saving" :disabled="!dirty">{{ __('Save rates') }}</Button>
			</ActionBar>
		</Card>
	</form>
</template>
