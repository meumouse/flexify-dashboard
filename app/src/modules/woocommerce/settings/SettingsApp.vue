<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import PageShell from '@/shell/PageShell.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import NavMenu, { type NavMenuItem } from '@/ui/NavMenu.vue';
import PageHeader from '@/ui/PageHeader.vue';
import { toIconRef } from '@/ui/icons/registry';
import { settingsTabIcon } from '@/shared/woo/settings';
import { useStoreSettings } from './store';

/**
 * WooCommerce → Settings: the tabs in a row across the top, each with its icon (they scroll sideways
 * on a narrow screen), the sections of the tab under them, and the section's view. Tabs and sections are page loads, as in WooCommerce: each one
 * prints its own schema, and a section the panel cannot draw opens on WooCommerce's screen.
 */

const settings = useStoreSettings();

const tabs = computed<NavMenuItem[]>(() => settings.boot.tabs.map((tab) => ({ id: tab.id, label: tab.label, href: tab.url, icon: toIconRef(settingsTabIcon(tab.id)) })));
const sections = computed<NavMenuItem[]>(() => settings.boot.sections.map((section) => ({ id: section.id || 'default', label: section.label, href: section.url })));
const currentTab = computed(() => settings.boot.tabs.find((tab) => tab.id === settings.boot.tab));
</script>

<template>
	<PageShell width="full">
		<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
			<PageHeader :title="currentTab?.label ?? __('Settings')" :description="__('Store settings, saved by WooCommerce itself.')">
				<template #actions>
					<Button variant="outline" icon="arrow-up-right" :href="settings.boot.classic_url">{{ __('Classic screen') }}</Button>
				</template>
			</PageHeader>

			<Card flush>
				<div class="fd:p-2">
					<NavMenu :items="tabs" :active-id="settings.boot.tab" orientation="horizontal" variant="pills" :label="__('Settings tabs')" />
				</div>
			</Card>

			<div v-if="sections.length > 1">
				<NavMenu :items="sections" :active-id="settings.boot.section || 'default'" orientation="horizontal" variant="pills" :show-icons="false" :label="__('Sections')" />
			</div>

			<div class="fd:flex fd:min-w-0 fd:flex-col fd:gap-6">
				<RouterView />
			</div>
		</div>
	</PageShell>
</template>
