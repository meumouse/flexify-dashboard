<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import PageShell from '@/shell/PageShell.vue';
import Card from '@/ui/Card.vue';
import NavMenu, { type NavMenuItem } from '@/ui/NavMenu.vue';
import PageHeader from '@/ui/PageHeader.vue';
import { toIconRef } from '@/ui/icons/registry';
import ExportView from './ExportView.vue';
import ImportView from './ImportView.vue';
import { toolsScreen } from './screen';
import ToolsHome from './ToolsHome.vue';

/** Tools → Available Tools, Import and Export: three page loads, as in WordPress, with one frame. */

const screen = toolsScreen();
const ICONS: Record<string, string> = { tools: 'cog', import: 'arrow-down', export: 'arrow-up-right' };

const tabs = computed<NavMenuItem[]>(() => screen.tabs.map((tab) => ({ id: tab.id, label: tab.label, href: tab.url, icon: toIconRef(ICONS[tab.id] ?? 'cog') })));
const title = computed(() => screen.tabs.find((tab) => tab.id === screen.view)?.label ?? __('Tools'));
</script>

<template>
	<PageShell>
		<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
			<PageHeader :title="title" />

			<Card v-if="tabs.length > 1" flush>
				<div class="fd:p-2">
					<NavMenu :items="tabs" :active-id="screen.view" orientation="horizontal" variant="pills" :label="__('Tools')" />
				</div>
			</Card>

			<ExportView v-if="screen.view === 'export'" />
			<ImportView v-else-if="screen.view === 'import'" />
			<ToolsHome v-else />
		</div>
	</PageShell>
</template>
