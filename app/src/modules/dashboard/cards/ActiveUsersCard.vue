<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import Notice from '@/ui/Notice.vue';
import CardState from './CardState.vue';
import { type WithProviderError } from './analytics';
import { compactNumber, useCardQuery } from './shared';

/** Who is on the site right now, and on which pages. */
type ActiveUsers = WithProviderError & { active_users?: number; by_page?: { page_url: string; active_users: number }[] };

const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const active = useCardQuery<ActiveUsers>(['analytics', 'active-users', timezone], 'flexify-dashboard/v1/analytics/active-users', () => ({ timezone, browser_time: new Date().toISOString() }));
const data = computed(() => active.data.value ?? {});
</script>

<template>
	<CardState v-if="active.isLoading.value" state="loading" :rows="2" />
	<CardState v-else-if="active.error.value" state="error" />
	<Notice v-else-if="data._error" tone="warning">{{ data._error }}</Notice>
	<div v-else>
		<div class="flex items-center gap-3">
			<span class="relative flex size-3" aria-hidden="true">
				<span class="absolute inline-flex size-full rounded-full bg-success-400 opacity-60 motion-safe:animate-ping" />
				<span class="relative inline-flex size-3 rounded-full bg-success-500" />
			</span>
			<p class="text-title-sm font-bold text-gray-800 dark:text-white/90">{{ compactNumber(data.active_users ?? 0) }}</p>
			<p class="text-theme-sm text-gray-500 dark:text-gray-400">{{ __('right now') }}</p>
		</div>
		<ul v-if="data.by_page?.length" class="mt-4 grid gap-2">
			<li v-for="page in data.by_page.slice(0, 5)" :key="page.page_url" class="flex items-center justify-between gap-3 text-theme-sm">
				<span class="min-w-0 truncate text-gray-700 dark:text-gray-300">{{ page.page_url }}</span>
				<span class="shrink-0 font-medium text-gray-800 dark:text-white/90">{{ page.active_users }}</span>
			</li>
		</ul>
	</div>
</template>
