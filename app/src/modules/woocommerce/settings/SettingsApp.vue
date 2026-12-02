<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import PageShell from '@/shell/PageShell.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import NavMenu, { type NavMenuItem } from '@/ui/NavMenu.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Select from '@/ui/Select.vue';
import { useStoreSettings } from './store';

/**
 * WooCommerce → Settings: the tabs beside the page (a select on a phone), the sections of the tab
 * above it, and the section's view. Tabs and sections are page loads, as in WooCommerce: each one
 * prints its own schema, and a section the panel cannot draw opens on WooCommerce's screen.
 */

const settings = useStoreSettings();

const tabs = computed<NavMenuItem[]>(() => settings.boot.tabs.map((tab) => ({ id: tab.id, label: tab.label, href: tab.url })));
const sections = computed<NavMenuItem[]>(() => settings.boot.sections.map((section) => ({ id: section.id || 'default', label: section.label, href: section.url })));
const currentTab = computed(() => settings.boot.tabs.find((tab) => tab.id === settings.boot.tab));
const tabOptions = computed(() => settings.boot.tabs.map((tab) => ({ value: tab.url, label: tab.label })));

function go(url: string): void {
	window.location.assign(url);
}
</script>

<template>
	<PageShell width="full">
		<div class="flex flex-col gap-6 @container">
			<PageHeader :title="currentTab?.label ?? __('Settings')" :description="__('Store settings, saved by WooCommerce itself.')">
				<template #actions>
					<Button variant="outline" icon="arrow-up-right" :href="settings.boot.classic_url">{{ __('Classic screen') }}</Button>
				</template>
			</PageHeader>

			<div class="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
				<div class="lg:hidden">
					<Select :model-value="currentTab?.url ?? ''" :options="tabOptions" :aria-label="__('Settings tab')" @update:model-value="go" />
				</div>

				<Card flush tag="aside" class="sticky top-24 hidden self-start lg:block">
					<div class="max-h-[calc(100dvh-12rem)] overflow-y-auto p-2">
						<NavMenu :items="tabs" :active-id="settings.boot.tab" :label="__('Settings tabs')" />
					</div>
				</Card>

				<div class="flex min-w-0 flex-col gap-6">
					<div v-if="sections.length > 1" class="overflow-x-auto">
						<NavMenu :items="sections" :active-id="settings.boot.section || 'default'" orientation="horizontal" variant="pills" :label="__('Sections')" />
					</div>
					<RouterView />
				</div>
			</div>
		</div>
	</PageShell>
</template>
