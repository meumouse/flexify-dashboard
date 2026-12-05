<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useFragments } from '@/composables/useFragments';
import { __ } from '@/core/i18n';
import PageShell from '@/shell/PageShell.vue';
import Button from '@/ui/Button.vue';
import NavMenu, { type NavMenuItem } from '@/ui/NavMenu.vue';
import PageHeader from '@/ui/PageHeader.vue';
import { statusBoot } from './boot';

/** WooCommerce → Status: the system report, the tools, the logs and the scheduled actions. */

const route = useRoute();
const boot = statusBoot();

// Tabs other plugins add to the status screen: each opens on the classic screen, where its own script runs.
const fragments = useFragments({ region: 'woo-status' }, { rootKey: ['woo', 'status'] });
const tabUrl = (tab: string): string => {
	const url = new URL(boot.classic_url, window.location.href);

	url.searchParams.set('tab', tab);
	url.searchParams.delete('fd_classic');

	return url.toString();
};

const own: NavMenuItem[] = [
	{ id: 'status', label: __('System status'), to: '/' },
	{ id: 'tools', label: __('Tools'), to: '/tools' },
	{ id: 'logs', label: __('Logs'), to: '/logs' },
	{ id: 'actions', label: __('Scheduled actions'), to: '/scheduled-actions' },
];
const items = computed<NavMenuItem[]>(() => [...own, ...fragments.tabs.value.map((tab) => ({ id: `plugin-${tab.id}`, label: tab.label, href: tabUrl(tab.id) }))]);

const active = computed(() => own.find((item) => item.to !== '/' && route.path.startsWith(String(item.to)))?.id ?? 'status');
const title = computed(() => own.find((item) => item.id === active.value)?.label ?? __('Status'));
</script>

<template>
	<PageShell width="full">
		<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
			<PageHeader :title="title" :description="__('Status')">
				<template #actions>
					<Button variant="outline" icon="arrow-up-right" :href="boot.classic_url">{{ __('Classic screen') }}</Button>
				</template>
			</PageHeader>
			<div class="fd:relative fd:overflow-x-auto">
				<NavMenu :items="items" :active-id="active" orientation="horizontal" variant="pills" :label="__('Status sections')" />
			</div>
			<RouterView />
		</div>
	</PageShell>
</template>
