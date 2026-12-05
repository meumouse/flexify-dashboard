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
		<div class="fd:flex fd:items-center fd:gap-3">
			<span class="fd:relative fd:flex fd:size-3" aria-hidden="true">
				<span class="fd:absolute fd:inline-flex fd:size-full fd:rounded-full fd:bg-success-400 fd:opacity-60 fd:motion-safe:animate-ping" />
				<span class="fd:relative fd:inline-flex fd:size-3 fd:rounded-full fd:bg-success-500" />
			</span>
			<p class="fd:text-title-sm fd:font-bold fd:text-gray-800 fd:dark:text-white/90">{{ compactNumber(data.active_users ?? 0) }}</p>
			<p class="fd:text-theme-sm fd:text-gray-500 fd:dark:text-gray-400">{{ __('right now') }}</p>
		</div>
		<ul v-if="data.by_page?.length" class="fd:mt-4 fd:grid fd:gap-2">
			<li v-for="page in data.by_page.slice(0, 5)" :key="page.page_url" class="fd:flex fd:items-center fd:justify-between fd:gap-3 fd:text-theme-sm">
				<span class="fd:min-w-0 fd:truncate fd:text-gray-700 fd:dark:text-gray-300">{{ page.page_url }}</span>
				<span class="fd:shrink-0 fd:font-medium fd:text-gray-800 fd:dark:text-white/90">{{ page.active_users }}</span>
			</li>
		</ul>
	</div>
</template>
