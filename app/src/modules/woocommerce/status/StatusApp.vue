<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { __ } from '@/core/i18n';
import PageShell from '@/shell/PageShell.vue';
import StoreNav from '../components/StoreNav.vue';
import Button from '@/ui/Button.vue';
import NavMenu, { type NavMenuItem } from '@/ui/NavMenu.vue';
import PageHeader from '@/ui/PageHeader.vue';
import { statusBoot } from './boot';

/** WooCommerce → Status: the system report, the tools, the logs and the scheduled actions. */

const route = useRoute();
const boot = statusBoot();

const items: NavMenuItem[] = [
	{ id: 'status', label: __('System status'), to: '/' },
	{ id: 'tools', label: __('Tools'), to: '/tools' },
	{ id: 'logs', label: __('Logs'), to: '/logs' },
	{ id: 'actions', label: __('Scheduled actions'), to: '/scheduled-actions' },
];

const active = computed(() => items.find((item) => item.to !== '/' && route.path.startsWith(String(item.to)))?.id ?? 'status');
const title = computed(() => items.find((item) => item.id === active.value)?.label ?? __('Status'));
</script>

<template>
	<PageShell width="full">
		<div class="flex flex-col gap-6 @container">
			<StoreNav />
			<PageHeader :title="title" :description="__('Status')">
				<template #actions>
					<Button variant="outline" icon="arrow-up-right" :href="boot.classic_url">{{ __('Classic screen') }}</Button>
				</template>
			</PageHeader>
			<div class="overflow-x-auto">
				<NavMenu :items="items" :active-id="active" orientation="horizontal" variant="pills" :label="__('Status sections')" />
			</div>
			<RouterView />
		</div>
	</PageShell>
</template>
