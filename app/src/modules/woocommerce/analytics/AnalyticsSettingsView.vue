<script setup lang="ts">
import { useQuery, useQueryCache } from '@pinia/colada';
import { computed, ref, watch } from 'vue';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import ActionBar from '@/ui/ActionBar.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import Notice from '@/ui/Notice.vue';
import Progress from '@/ui/Progress.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { apiSettingsSchema, apiValuesToSave, initialValues, type ApiSetting, type SettingsValues } from '@/shared/woo/settings';
import { useWooApi } from '../api';
import SettingsField from '@/modules/settings-schema/SettingsField.vue';
import { useWooStore } from '../store';

/**
 * Analytics settings — the `wc_admin` settings group WooCommerce's own screen saves — and the import
 * of orders placed before Analytics was on, with its progress.
 */

interface ImportStatus {
	is_importing: boolean;
	imported?: { customers: number; orders: number };
	total?: { customers: number; orders: number };
}

const woo = useWooStore();
const toasts = useToasts();
const cache = useQueryCache();
const { wc, analytics } = useWooApi();
const KEY = ['woo', 'analytics', 'settings'];

const settings = useQuery<ApiSetting[]>({ key: KEY, query: () => wc.request('GET', 'settings/wc_admin') });

// The statuses have no options in the route; they are the store's order statuses.
const schema = computed(() => {
	const list = (settings.data.value ?? [])
		.filter((setting) => ['woocommerce_excluded_report_order_statuses', 'woocommerce_actionable_order_statuses', 'woocommerce_analytics_scheduled_import'].includes(setting.id))
		.map((setting) => (setting.type === 'multiselect' && !setting.options ? { ...setting, options: Object.fromEntries(woo.data.order_statuses.map((status) => [status.value, status.label])) } : setting));

	return apiSettingsSchema(Object.fromEntries(list.map((setting) => [setting.id, setting])));
});

const values = ref<SettingsValues>({});
const start = ref('');
const saving = ref(false);

watch(
	schema,
	(value) => {
		values.value = initialValues(value);
		start.value = JSON.stringify(values.value);
	},
	{ immediate: true },
);

const dirty = computed(() => JSON.stringify(values.value) !== start.value);

async function save(): Promise<void> {
	saving.value = true;

	try {
		const update = Object.entries(apiValuesToSave(schema.value, values.value)).map(([id, value]) => ({ id, value }));

		await wc.request('POST', 'settings/wc_admin/batch', { update });
		refreshQueries(cache, KEY);
		toasts.success(__('Settings saved'));
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		saving.value = false;
	}
}

/* Historical data ------------------------------------------------------------------------------------ */

const skipExisting = ref(true);
const status = useQuery<ImportStatus>({ key: [...KEY, 'import'], query: () => analytics.request('GET', 'reports/import/status') });
const importing = computed(() => status.data.value?.is_importing === true);
const progress = computed(() => {
	const total = status.data.value?.total?.orders ?? 0;

	return total ? Math.round(((status.data.value?.imported?.orders ?? 0) / total) * 100) : 0;
});

let timer: ReturnType<typeof setInterval> | undefined;

watch(
	importing,
	(running) => {
		clearInterval(timer);

		// The import runs in the background (Action Scheduler); the screen asks how far it got.
		if (running) {
			timer = setInterval(() => void status.refetch(), 3000);
		}
	},
	{ immediate: true },
);

async function startImport(): Promise<void> {
	try {
		await analytics.request('POST', `reports/import?skip_existing=${skipExisting.value ? 'true' : 'false'}`);
		await status.refetch();
		toasts.success(__('The import started'));
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6">
		<Card :title="__('Settings')" :description="__('Which orders count in the reports and which need action.')">
			<Skeleton v-if="settings.isPending.value" height="10rem" />
			<Notice v-else-if="settings.error.value" tone="error">{{ errorMessage(settings.error.value) }}</Notice>
			<form v-else class="fd:flex fd:flex-col fd:gap-5" novalidate @submit.prevent="save">
				<SettingsField v-for="field in schema.groups[0].fields" :key="field.id" v-model="values[field.id]" :field="field" classic-url="" />
				<ActionBar>
					<Button type="submit" :loading="saving" :disabled="!dirty">{{ __('Save changes') }}</Button>
				</ActionBar>
			</form>
		</Card>

		<Card :title="__('Historical data')" :description="__('Orders placed before Analytics was on are not in the reports until they are imported.')">
			<div class="fd:flex fd:flex-col fd:gap-4">
				<Checkbox v-model="skipExisting" :label="__('Skip orders already imported')" :disabled="importing" />
				<Progress v-if="importing" :value="progress" :label="sprintf(__('Imported %d%%'), progress)" />
				<ActionBar>
					<Button icon="refresh-cw" :loading="importing" @click="startImport">{{ __('Import historical data') }}</Button>
				</ActionBar>
			</div>
		</Card>
	</div>
</template>
