<script setup lang="ts">
import { useQuery } from '@pinia/colada';
import { computed } from 'vue';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import DescriptionList from '@/ui/DescriptionList.vue';
import Notice from '@/ui/Notice.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { statusReportText, statusValue, type StatusSection } from '@/shared/woo/systemStatus';
import { useWooApi } from '../api';

/** The system report: where the store runs, its database, theme and plugins, copied as text for support. */

interface SystemStatus {
	environment: Record<string, unknown>;
	database: Record<string, unknown>;
	active_plugins: { plugin: string; name: string; version: string; author_name: string }[];
	theme: Record<string, unknown>;
	settings: Record<string, unknown>;
	security: Record<string, unknown>;
}

const { wc } = useWooApi();
const toasts = useToasts();
const status = useQuery<SystemStatus>({ key: ['woo', 'system-status'], query: () => wc.request('GET', 'system_status') });

const value = (input: unknown) => statusValue(input, __('Yes'), __('No'));

const sections = computed<StatusSection[]>(() => {
	const data = status.data.value;

	if (!data) {
		return [];
	}

	const env = data.environment;

	return [
		{
			title: __('WordPress environment'),
			rows: [
				{ label: __('Site address'), value: value(env.site_url) },
				{ label: __('WooCommerce version'), value: value(env.version) },
				{ label: __('WordPress version'), value: value(env.wp_version) },
				{ label: __('Multisite'), value: value(env.wp_multisite) },
				{ label: __('Memory limit'), value: value(env.wp_memory_limit) },
				{ label: __('Debug mode'), value: value(env.wp_debug_mode) },
				{ label: __('Cron'), value: value(env.wp_cron) },
				{ label: __('Language'), value: value(env.language) },
			],
		},
		{
			title: __('Server environment'),
			rows: [
				{ label: __('Server info'), value: value(env.server_info) },
				{ label: __('PHP version'), value: value(env.php_version) },
				{ label: __('PHP post max size'), value: value(env.php_post_max_size) },
				{ label: __('PHP time limit'), value: value(env.php_max_execution_time) },
				{ label: __('MySQL version'), value: value(env.mysql_version_string ?? env.mysql_version) },
				{ label: __('Max upload size'), value: value(env.max_upload_size) },
				{ label: __('Default timezone'), value: value(env.default_timezone) },
				{ label: __('Secure connection (HTTPS)'), value: value(data.security?.secure_connection) },
			],
		},
		{
			title: __('Database'),
			rows: [
				{ label: __('WooCommerce database version'), value: value(data.database.wc_database_version) },
				{ label: __('Database prefix'), value: value(data.database.database_prefix) },
			],
		},
		{
			title: __('Theme'),
			rows: [
				{ label: __('Name'), value: value(data.theme.name) },
				{ label: __('Version'), value: value(data.theme.version) },
				{ label: __('Child theme'), value: value(data.theme.is_child_theme) },
				{ label: __('Block theme'), value: value(data.theme.is_block_theme) },
			],
		},
		{
			title: __('Active plugins'),
			rows: data.active_plugins.map((plugin) => ({ label: plugin.name, value: `${plugin.version} — ${plugin.author_name}` })),
		},
	];
});

async function copy(): Promise<void> {
	try {
		await navigator.clipboard.writeText(statusReportText(sections.value));
		toasts.success(__('The report was copied'));
	} catch {
		toasts.error(__('Could not copy. Your browser did not allow it.'));
	}
}
</script>

<template>
	<Notice v-if="status.error.value" tone="error">{{ errorMessage(status.error.value) }}</Notice>
	<Skeleton v-else-if="status.isPending.value" height="24rem" rounded="card" />
	<div v-else class="flex flex-col gap-6">
		<Card>
			<div class="flex flex-wrap items-center gap-3">
				<p class="min-w-0 flex-1 text-theme-sm text-ui-muted">{{ __('Paste this report when you ask for support: it says where and how the store runs.') }}</p>
				<Button icon="copy" @click="copy">{{ __('Copy for support') }}</Button>
			</div>
		</Card>
		<div class="grid gap-6 @5xl:grid-cols-2">
			<Card v-for="section in sections" :key="section.title" :title="section.title">
				<DescriptionList :items="section.rows" :columns="2" />
			</Card>
		</div>
	</div>
</template>
