<script setup lang="ts">
import { computed } from 'vue';
import { __, sprintf } from '@/core/i18n';
import { useSessionStore } from '@/stores/session';
import Link from '@/ui/Link.vue';
import LabelledBar from './LabelledBar.vue';
import Icon from '@/ui/icons/Icon.vue';
import CardState from './CardState.vue';
import { useCardQuery } from './shared';

/** Versions, memory and disk use, pending updates: whether the site needs attention. */
type ServerHealth = {
	wordpress?: { version?: string; core_updates?: number; ssl_status?: string; timezone?: string };
	php?: { version?: string; memory_usage?: number; memory_limit?: number };
	server?: { disk_space?: { used: number; total: number } };
	plugins?: { updates_available?: number };
	themes?: { updates_available?: number };
};

const health = useCardQuery<ServerHealth>(['server-health'], 'flexify-dashboard/v1/server-health');

const session = useSessionStore();
const data = computed(() => health.data.value ?? {});
const updates = computed(() => (data.value.plugins?.updates_available ?? 0) + (data.value.themes?.updates_available ?? 0) + (data.value.wordpress?.core_updates ?? 0));

/** Use of a resource as a percentage, and how worried to be about it. */
const usage = (used: number, total: number) => {
	const percent = total ? Math.min(100, Math.round((used / total) * 100)) : 0;

	return { percent, tone: percent >= 90 ? 'danger' : percent >= 75 ? 'warning' : 'success' } as const;
};

const memory = computed(() => (data.value.php?.memory_limit ? usage(data.value.php.memory_usage ?? 0, data.value.php.memory_limit) : null));
const disk = computed(() => (data.value.server?.disk_space ? usage(data.value.server.disk_space.used, data.value.server.disk_space.total) : null));
</script>

<template>
	<CardState v-if="health.isLoading.value" state="loading" :rows="4" />
	<CardState v-else-if="health.error.value || !health.data.value" state="error" />
	<div v-else class="fd:grid fd:gap-5">
		<div class="fd:grid fd:grid-cols-2 fd:gap-4 fd:text-theme-sm">
			<div>
				<p class="fd:text-gray-500 fd:dark:text-gray-400">WordPress</p>
				<p class="fd:font-medium fd:text-gray-800 fd:dark:text-white/90">{{ data.wordpress?.version ?? '—' }}</p>
			</div>
			<div>
				<p class="fd:text-gray-500 fd:dark:text-gray-400">PHP</p>
				<p class="fd:font-medium fd:text-gray-800 fd:dark:text-white/90">{{ data.php?.version ?? '—' }}</p>
			</div>
		</div>
		<LabelledBar
			v-if="memory"
			:value="memory.percent"
			:display="`${memory.percent}%`"
			:tone="memory.tone"
			:label="sprintf(__('Memory: %sMB of %sMB'), String(data.php?.memory_usage ?? 0), String(data.php?.memory_limit))"
		/>
		<LabelledBar
			v-if="disk"
			:value="disk.percent"
			:display="`${disk.percent}%`"
			:tone="disk.tone"
			:label="sprintf(__('Disk: %sGB of %sGB'), String(data.server?.disk_space?.used), String(data.server?.disk_space?.total))"
		/>
		<div class="fd:flex fd:items-center fd:gap-2 fd:rounded-xl fd:bg-gray-50 fd:px-3 fd:py-2 fd:text-theme-sm fd:dark:bg-white/[0.03]">
			<Icon :icon="updates ? 'refresh-cw' : 'check-circle'" :size="18" :class="updates ? 'fd:text-ui-warning' : 'fd:text-ui-success'" />
			<span class="fd:text-gray-700 fd:dark:text-gray-300">{{ updates ? sprintf(__('%d update(s) available'), updates) : __('Everything is up to date') }}</span>
		</div>
		<dl class="fd:grid fd:gap-2 fd:text-theme-sm">
			<div class="fd:flex fd:justify-between fd:gap-4">
				<dt class="fd:text-gray-500 fd:dark:text-gray-400">{{ __('SSL') }}</dt>
				<dd class="fd:font-medium fd:text-gray-800 fd:dark:text-white/90">{{ data.wordpress?.ssl_status ?? '—' }}</dd>
			</div>
			<div class="fd:flex fd:justify-between fd:gap-4">
				<dt class="fd:text-gray-500 fd:dark:text-gray-400">{{ __('Timezone') }}</dt>
				<dd class="fd:font-medium fd:text-gray-800 fd:dark:text-white/90">{{ data.wordpress?.timezone ?? '—' }}</dd>
			</div>
		</dl>
		<!-- The card is the glance; the checks and what to do about them are in Site Health and Updates. -->
		<p class="fd:flex fd:flex-wrap fd:gap-x-4 fd:gap-y-1 fd:text-theme-sm">
			<Link v-if="session.can('view_site_health_checks')" :href="`${session.urls.admin}site-health.php`">{{ __('Site Health') }}</Link>
			<Link v-if="updates && session.can('update_core')" :href="`${session.urls.admin}update-core.php`">{{ __('Updates') }}</Link>
		</p>
	</div>
</template>
