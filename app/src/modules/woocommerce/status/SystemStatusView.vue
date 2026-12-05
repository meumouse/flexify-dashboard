<script setup lang="ts">
import { useQuery } from '@pinia/colada';
import { computed } from 'vue';
import { useFragments } from '@/composables/useFragments';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import DescriptionList from '@/ui/DescriptionList.vue';
import ExtensionFragment from '@/ui/ExtensionFragment.vue';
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
	/** WooCommerce Subscriptions adds its block when it is active. */
	subscriptions?: {
		mode?: string;
		live_url?: string;
		wcs_debug?: boolean;
		report_cache_enabled?: boolean;
		cache_update_failures?: number;
		statuses?: Record<string, number> | unknown[];
		subscriptions_by_payment_gateway?: Record<string, Record<string, number>> | unknown[];
	};
}

const { wc } = useWooApi();
const toasts = useToasts();
const status = useQuery<SystemStatus>({ key: ['woo', 'system-status'], query: () => wc.request('GET', 'system_status') });

const value = (input: unknown) => statusValue(input, __('Yes'), __('No'));

// The sections extensions print under the report on the classic screen (`woocommerce_system_status_report`).
const fragments = useFragments({ region: 'woo-status' }, { rootKey: ['woo', 'status'] });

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
		...(data.subscriptions ? [subscriptionsSection(data.subscriptions)] : []),
	];
});

/** What WooCommerce Subscriptions reports about itself: live or staging mode, counts, report cache. */
function subscriptionsSection(block: NonNullable<SystemStatus['subscriptions']>): StatusSection {
	const counts = Array.isArray(block.statuses) ? {} : (block.statuses ?? {});

	return {
		title: __('WooCommerce Subscriptions'),
		rows: [
			{ label: __('Mode'), value: block.mode === 'staging' ? __('Staging (renewals are manual)') : __('Live') },
			{ label: __('Live address'), value: value(block.live_url) },
			{ label: __('Debug mode'), value: value(block.wcs_debug) },
			{ label: __('Report cache'), value: value(block.report_cache_enabled) },
			{ label: __('Report cache failures'), value: value(block.cache_update_failures ?? 0) },
			...Object.entries(counts).map(([status, count]) => ({ label: sprintf(__('Subscriptions: %s'), status.replace(/^wc-/, '')), value: String(count) })),
		],
	};
}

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
	<div v-else class="fd:flex fd:flex-col fd:gap-6">
		<Card>
			<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3">
				<p class="fd:min-w-0 fd:flex-1 fd:text-theme-sm fd:text-ui-muted">{{ __('Paste this report when you ask for support: it says where and how the store runs.') }}</p>
				<Button icon="copy" @click="copy">{{ __('Copy for support') }}</Button>
			</div>
		</Card>
		<div class="fd:grid fd:gap-6 fd:@5xl:grid-cols-2">
			<Card v-for="section in sections" :key="section.title" :title="section.title">
				<DescriptionList :items="section.rows" :columns="2" />
			</Card>
		</div>
		<Card v-if="fragments.slot('report')" :title="__('From extensions')" data-testid="status-extensions">
			<ExtensionFragment name="report" :html="fragments.slot('report')" />
		</Card>
	</div>
</template>
