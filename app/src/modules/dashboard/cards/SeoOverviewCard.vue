<script setup lang="ts">
import { computed } from 'vue';
import { __, _n, sprintf } from '@/core/i18n';
import CardState from './CardState.vue';
import LabelledBar from './LabelledBar.vue';
import { compactNumber, useCardQuery } from './shared';

/**
 * How the published content stands with the site's SEO plugin: the scores its editor stored, and
 * how much of the content has no description of its own. The numbers are counted by the server
 * from what the plugin keeps (`seo/overview`).
 */
type SeoOverview = {
	plugin: { id: string; name: string } | null;
	total?: number;
	/** `null` while the plugin's analysis is off. */
	scores?: { good: number; ok: number; bad: number; none: number } | null;
	missing_description?: number;
};

const overview = useCardQuery<SeoOverview>(['seo-overview'], 'flexify-dashboard/v1/seo/overview');

const total = computed(() => overview.data.value?.total ?? 0);
const share = (count: number) => (total.value ? Math.round((count / total.value) * 100) : 0);

const bars = computed(() => {
	const scores = overview.data.value?.scores;

	if (!scores) {
		return [];
	}

	return [
		{ id: 'good', label: __('Good'), count: scores.good, tone: 'success' as const },
		{ id: 'ok', label: __('Needs improvement'), count: scores.ok, tone: 'warning' as const },
		{ id: 'bad', label: __('Poor'), count: scores.bad, tone: 'danger' as const },
		{ id: 'none', label: __('Not analysed'), count: scores.none, tone: 'primary' as const },
	];
});

const missing = computed(() => overview.data.value?.missing_description ?? 0);
</script>

<template>
	<CardState v-if="overview.isLoading.value" state="loading" />
	<CardState v-else-if="overview.error.value || !overview.data.value?.plugin" state="empty" icon="search" :message="__('No SEO plugin the panel talks to is active on this site.')" />
	<CardState v-else-if="!total" state="empty" icon="search" :message="__('Nothing is published yet.')" />
	<div v-else class="fd:flex fd:flex-col fd:gap-4" data-testid="seo-overview">
		<p class="fd:text-theme-sm fd:text-ui-muted">
			{{
				sprintf(
					/* translators: 1: number of published items, 2: name of the SEO plugin */
					_n('%1$s published item, as %2$s scores it', '%1$s published items, as %2$s scores them', total),
					compactNumber(total),
					overview.data.value.plugin.name,
				)
			}}
		</p>

		<div v-if="bars.length" class="fd:flex fd:flex-col fd:gap-3">
			<LabelledBar v-for="bar in bars" :key="bar.id" :value="share(bar.count)" :label="bar.label" :display="compactNumber(bar.count)" :tone="bar.tone" :data-band="bar.id" />
		</div>

		<dl class="fd:m-0 fd:flex fd:justify-between fd:gap-4 fd:border-t fd:border-ui-border fd:pt-3 fd:text-theme-sm">
			<dt class="fd:text-ui-muted">{{ __('Without a description of their own') }}</dt>
			<dd class="fd:m-0 fd:shrink-0 fd:font-medium fd:text-ui-text" data-testid="seo-overview-missing">{{ compactNumber(missing) }}</dd>
		</dl>
	</div>
</template>
