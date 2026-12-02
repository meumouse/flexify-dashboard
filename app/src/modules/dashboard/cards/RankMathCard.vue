<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import CardState from './CardState.vue';
import { useCardQuery } from './shared';

/** The sections of Rank Math's own dashboard widget, when Rank Math is installed. */
type RankMathSection = { enabled?: boolean; title?: string; subtitle?: string; report_url?: string; view_report_label?: string; items?: { label: string; value: string | number }[] };
type RankMathWidget = { plugin?: { version?: string }; sections?: Record<string, RankMathSection> };

const widget = useCardQuery<RankMathWidget>(['rank-math'], 'flexify-dashboard/v1/rank-math/dashboard-widget');
const sections = computed(() => Object.entries(widget.data.value?.sections ?? {}).filter(([, section]) => section.enabled));
</script>

<template>
	<CardState v-if="widget.isLoading.value" state="loading" />
	<CardState v-else-if="widget.error.value || !widget.data.value?.plugin?.version" state="empty" icon="search" :message="__('Rank Math is not available on this site.')" />
	<CardState v-else-if="!sections.length" state="empty" icon="search" :message="__('No Rank Math sections are enabled.')" />
	<div v-else class="grid gap-5 @2xl:grid-cols-2 @5xl:grid-cols-3">
		<section v-for="[key, section] in sections" :key="key">
			<div class="mb-3 flex items-start justify-between gap-3">
				<div class="min-w-0">
					<h4 class="truncate text-theme-sm font-semibold text-gray-900 dark:text-gray-100">{{ section.title ?? key }}</h4>
					<p v-if="section.subtitle" class="truncate text-theme-xs text-gray-500 dark:text-gray-400">{{ section.subtitle }}</p>
				</div>
				<a v-if="section.report_url" :href="section.report_url" class="shrink-0 text-theme-xs font-medium text-ui-primary hover:underline">{{ section.view_report_label ?? __('View report') }}</a>
			</div>
			<dl class="grid gap-2 text-theme-sm">
				<div v-for="item in section.items ?? []" :key="item.label" class="flex justify-between gap-4">
					<dt class="truncate text-gray-500 dark:text-gray-400">{{ item.label }}</dt>
					<dd class="shrink-0 font-medium text-gray-800 dark:text-white/90">{{ item.value }}</dd>
				</div>
			</dl>
		</section>
	</div>
</template>
