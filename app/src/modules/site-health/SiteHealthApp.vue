<script setup lang="ts">
import { computed } from 'vue';
import { useFragments } from '@/composables/useFragments';
import { __ } from '@/core/i18n';
import PageShell from '@/shell/PageShell.vue';
import Card from '@/ui/Card.vue';
import NavMenu, { type NavMenuItem } from '@/ui/NavMenu.vue';
import PageHeader from '@/ui/PageHeader.vue';
import { toIconRef } from '@/ui/icons/registry';
import InfoView from './InfoView.vue';
import { siteHealthScreen } from './screen';
import StatusView from './StatusView.vue';

/**
 * Tools → Site Health. Status and Info are two page loads, as in WordPress: each prints its own
 * data, complete with what plugins add, which is only known inside that request.
 */

const screen = siteHealthScreen();

// Tabs plugins add (`site_health_navigation_tabs`): each keeps the native screen, where its content is.
const fragments = useFragments({ region: 'site-health' });
const tabUrl = (tab: string): string => {
	const url = new URL(screen.status_url, window.location.href);

	url.searchParams.set('tab', tab);

	return url.toString();
};

const tabs = computed<NavMenuItem[]>(() => [
	{ id: 'status', label: __('Status'), href: screen.status_url, icon: toIconRef('check-circle') },
	{ id: 'info', label: __('Info'), href: screen.info_url, icon: toIconRef('info-circle') },
	...fragments.tabs.value.map((tab) => ({ id: `plugin-${tab.id}`, label: tab.label, href: tabUrl(tab.id) })),
]);
</script>

<template>
	<PageShell>
		<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
			<PageHeader :title="__('Site Health')" :description="screen.view === 'info' ? __('What WordPress knows about this site and its server.') : __('What WordPress checked, and what deserves attention.')" />

			<Card flush>
				<div class="fd:p-2">
					<NavMenu :items="tabs" :active-id="screen.view" orientation="horizontal" variant="pills" :label="__('Site Health views')" />
				</div>
			</Card>

			<InfoView v-if="screen.view === 'info'" />
			<StatusView v-else />
		</div>
	</PageShell>
</template>
