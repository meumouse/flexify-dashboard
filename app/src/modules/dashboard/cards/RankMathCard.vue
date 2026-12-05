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
	<div v-else class="fd:grid fd:gap-5 fd:@2xl:grid-cols-2 fd:@5xl:grid-cols-3">
		<section v-for="[key, section] in sections" :key="key">
			<div class="fd:mb-3 fd:flex fd:items-start fd:justify-between fd:gap-3">
				<div class="fd:min-w-0">
					<h4 class="fd:truncate fd:text-theme-sm fd:font-semibold fd:text-gray-900 fd:dark:text-gray-100">{{ section.title ?? key }}</h4>
					<p v-if="section.subtitle" class="fd:truncate fd:text-theme-xs fd:text-gray-500 fd:dark:text-gray-400">{{ section.subtitle }}</p>
				</div>
				<a v-if="section.report_url" :href="section.report_url" class="fd:shrink-0 fd:text-theme-xs fd:font-medium fd:text-ui-primary fd:hover:underline">{{ section.view_report_label ?? __('View report') }}</a>
			</div>
			<dl class="fd:grid fd:gap-2 fd:text-theme-sm">
				<div v-for="item in section.items ?? []" :key="item.label" class="fd:flex fd:justify-between fd:gap-4">
					<dt class="fd:truncate fd:text-gray-500 fd:dark:text-gray-400">{{ item.label }}</dt>
					<dd class="fd:shrink-0 fd:font-medium fd:text-gray-800 fd:dark:text-white/90">{{ item.value }}</dd>
				</div>
			</dl>
		</section>
	</div>
</template>
