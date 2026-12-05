<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useApi } from '@/core/api';
import { postAdminAjaxForm } from '@/core/api/ajax';
import { bootJson } from '@/core/boot';
import { safeHtml } from '@/core/html';
import { __, _n, sprintf } from '@/core/i18n';
import { countResults, healthScore, isHealthy, toHealthResult, type HealthResult, type HealthStatus } from '@/shared/wp/siteHealth';
import { SCREEN_SCRIPT_ID, parseScreen } from '@/shared/wp/screen';
import Accordion from '@/ui/Accordion.vue';
import Badge from '@/ui/Badge.vue';
import Card from '@/ui/Card.vue';
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';
import Progress from '@/ui/Progress.vue';
import { siteHealthScreen } from './screen';

/**
 * Site Health → Status: what WordPress checked about the site, the critical issues first, each with
 * what it means and what to do about it.
 *
 * The quick tests came with the page; the slow ones (a request to WordPress.org, a loopback) are run
 * here, one after the other, and join the list as they answer. When all are in, the totals are
 * stored the way the native screen stores them, so the count in the admin menu is the one shown here.
 */

const screen = siteHealthScreen();
const classicUrl = parseScreen(bootJson<unknown>(SCREEN_SCRIPT_ID, null)).classicUrl;
const { wp } = useApi();

const results = ref<HealthResult[]>([...(screen.results ?? [])]);
const pending = screen.pending ?? [];
const done = ref(0);
const running = computed(() => done.value < pending.length);

const counts = computed(() => countResults(results.value));
const score = computed(() => healthScore(counts.value));
const healthy = computed(() => isHealthy(counts.value));
const byStatus = (status: HealthStatus) => results.value.filter((result) => result.status === status);

const groups = computed(() =>
	[
		{ status: 'critical' as const, title: sprintf(_n('%d critical issue', '%d critical issues', counts.value.critical), counts.value.critical), tone: 'danger' as const },
		{ status: 'recommended' as const, title: sprintf(_n('%d recommended improvement', '%d recommended improvements', counts.value.recommended), counts.value.recommended), tone: 'warning' as const },
		{ status: 'good' as const, title: sprintf(_n('%d passed test', '%d passed tests', counts.value.good), counts.value.good), tone: 'success' as const },
	].filter((group) => counts.value[group.status] > 0),
);

onMounted(async () => {
	// In sequence: each of these makes the server call out or call itself, and six at once is a small flood.
	for (const test of pending) {
		try {
			results.value.push(toHealthResult(await wp.requestUrl<unknown>('GET', test.url), test.label));
		} catch {
			results.value.push({ test: test.id, label: test.label, status: 'recommended', badge: '', description: `<p>${__('This test could not be run.')}</p>`, actions: '' });
		}

		done.value += 1;
	}

	// Best effort: the menu count is a convenience, and the screen is right without it.
	if (screen.ajax_url) {
		void postAdminAjaxForm(screen.ajax_url, { action: 'health-check-site-status-result', _wpnonce: screen.count_nonce, counts: { ...counts.value } }).catch(() => undefined);
	}
});

const prose = 'fd:text-theme-sm fd:text-ui-text fd:[&_a]:text-ui-primary fd:[&_a]:underline fd:[&_li]:ms-5 fd:[&_li]:list-disc fd:[&_p]:mb-3';
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6" data-testid="health-status">
		<Card>
			<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-x-6 fd:gap-y-4">
				<Progress variant="ring" :value="score" :size="88" :tone="healthy ? 'success' : counts.critical ? 'danger' : 'warning'" :label="__('Site health score')" />
				<div class="fd:min-w-0 fd:flex-1 fd:basis-64">
					<h2 class="fd:font-medium fd:text-ui-text" data-testid="health-verdict">{{ healthy ? __('Good') : __('Should be improved') }}</h2>
					<p class="fd:mt-1 fd:text-theme-sm fd:text-ui-muted">
						{{ __('The checks below look at the configuration of the site and of the server it runs on, and point at what deserves attention.') }}
					</p>
					<p v-if="running" class="fd:mt-2 fd:text-theme-sm fd:text-ui-muted" role="status">{{ sprintf(__('Running the slower tests… %1$d of %2$d'), done, pending.length) }}</p>
				</div>
			</div>
		</Card>

		<Notice v-if="screen.unrunnable" tone="info">
			{{ sprintf(_n('%d test a plugin added can only be run on the classic screen.', '%d tests plugins added can only be run on the classic screen.', screen.unrunnable), screen.unrunnable) }}
			<Link :href="classicUrl">{{ __('Open the classic screen') }}</Link>
		</Notice>

		<Card v-for="group in groups" :key="group.status" :title="group.title" :data-group="group.status">
			<Accordion v-for="result in byStatus(group.status)" :key="result.test || result.label" :title="result.label" :description="result.badge">
				<!-- eslint-disable-next-line vue/no-v-html -- cleaned by safeHtml -->
				<div :class="prose" v-html="safeHtml(result.description)" />
				<!-- eslint-disable-next-line vue/no-v-html -- cleaned by safeHtml -->
				<div v-if="result.actions" :class="['fd:mt-2', prose]" v-html="safeHtml(result.actions)" />
				<Badge v-if="group.status !== 'good'" :tone="group.tone" class="fd:mt-2">{{ group.status === 'critical' ? __('Critical') : __('Recommended') }}</Badge>
			</Accordion>
		</Card>
	</div>
</template>
