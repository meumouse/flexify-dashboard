<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { __, sprintf } from '@/core/i18n';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import NavMenu, { type NavMenuItem } from '@/ui/NavMenu.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { toIconRef } from '@/ui/icons/registry';
import SearchBox from '@/ui/SearchBox.vue';
import { useRouteFilters } from '@/composables/useRouteFilters';
import { useUnsavedChanges } from '@/composables/useUnsavedChanges';
import SettingField from './SettingField.vue';
import { useLicence, useSaveSettings, useStoredSettings } from './api';
import { groupCategories, settingsCategories } from './categories';
import { countByCategory, hasChanges, settingDefinitions, visibleSettings, type Settings } from './schema';

/**
 * The settings screen: the sections on the side (a select below 1024px, where seventeen of them
 * would push the settings a screen down), the settings of the chosen one, and a Save bar that
 * follows the page while there is something to save.
 *
 * What the settings are comes from the schema shared with the 2.0.0 extensions, so a setting added
 * there appears here without this file knowing about it. The section and the search live in the
 * address (`#/?category=menu&search=logo`).
 */
const { filters, setFilters } = useRouteFilters({ category: 'general', search: '' });
const stored = useStoredSettings();
const save = useSaveSettings();
const draft = ref<Settings | null>(null);

// What the server has replaces the draft: on load, after a save and after a reset.
watch(
	() => stored.data.value,
	(data) => {
		if (data) {
			draft.value = { ...data };
		}
	},
	{ immediate: true },
);

const dirty = computed(() => hasChanges(draft.value, stored.data.value));

useUnsavedChanges(dirty, { confirmRouteLeave: false });

const definitions = settingDefinitions();
const counts = countByCategory(definitions);
const categories = settingsCategories();
const category = computed(() => filters.value.category);
const search = computed(() => filters.value.search);
const current = computed(() => categories.find((item) => item.value === category.value) ?? categories[0]);
const shown = computed(() => visibleSettings(definitions, draft.value ?? {}, current.value.value, search.value));
const dangerous = computed(() => current.value.value === 'advanced' && !search.value);

// The licence decides what the site may use; without one those settings are shown but cannot be
// changed, which is more honest than hiding them. Whether it is active is what MDS last said.
const licence = useLicence();
const licensed = computed(() => Boolean(licence.data.value?.active));

const sectionOptions = computed(() => categories.map((item) => ({ value: item.value, label: item.label, meta: item.group })));

const navItems = computed<NavMenuItem[]>(() =>
	groupCategories(categories).flatMap(({ group, items }) =>
		items.map((item) => ({
			id: item.value,
			label: item.label,
			icon: toIconRef(item.icon),
			count: counts[item.value] ?? 0,
			group,
			to: item.value === 'general' ? '/' : `/?category=${item.value}`,
		})),
	),
);

const categoryLabel = (value: string) => categories.find((item) => item.value === value)?.label ?? value;

function change(patch: Settings): void {
	draft.value = { ...(draft.value ?? {}), ...patch };
}

function discard(): void {
	draft.value = { ...(stored.data.value ?? {}) };
}
</script>

<template>
	<PageHeader :title="__('Settings')" :description="search ? sprintf(__('%s setting(s) match'), String(shown.length)) : current.description" />

	<div class="mt-6 grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
		<div class="flex flex-col gap-3 sm:flex-row lg:hidden">
			<Select
				:model-value="current.value"
				:options="sectionOptions"
				:aria-label="__('Settings section')"
				class="w-full sm:flex-1"
				@update:model-value="(value: string) => setFilters({ category: value, search: '' })"
			/>
			<SearchBox :model-value="search" :label="__('Search settings')" :delay="0" class="w-full sm:flex-1" @update:model-value="(value: string) => setFilters({ search: value })" />
		</div>

		<Card flush tag="aside" class="sticky top-24 hidden self-start lg:block">
			<div class="border-b border-ui-border p-3">
				<SearchBox :model-value="search" :label="__('Search settings')" :delay="0" @update:model-value="(value: string) => setFilters({ search: value })" />
			</div>
			<div class="max-h-[calc(100dvh-14rem)] overflow-y-auto p-2">
				<NavMenu :items="navItems" :active-id="search ? '' : current.value" :label="__('Settings sections')" />
			</div>
		</Card>

		<div class="flex min-w-0 flex-col gap-5">
			<template v-if="!draft">
				<Card v-if="stored.error.value">
					<p class="text-theme-sm text-ui-muted">{{ __('The settings could not be loaded.') }}</p>
				</Card>
				<template v-else>
					<span class="sr-only" role="status">{{ __('Loading the settings') }}</span>
					<Skeleton height="24rem" rounded="card" />
				</template>
			</template>

			<Card v-else-if="!shown.length">
				<EmptyState icon="search" :title="__('No setting here matches that.')" />
			</Card>

			<Card
				v-else
				flush
				:title="dangerous ? __('Danger zone') : ''"
				:description="dangerous ? __('Resetting puts every setting back to how the plugin ships, for everyone.') : ''"
				:class="dangerous ? 'border-ui-danger/40' : ''"
				data-fd-settings-list
			>
				<ul class="divide-y divide-ui-border">
					<li v-for="setting in shown" :key="setting.id" class="grid gap-4 p-5 md:grid-cols-[18rem_minmax(0,1fr)]" :data-setting="setting.id">
						<div class="min-w-0">
							<div class="flex flex-wrap items-center gap-2">
								<h3 class="text-theme-sm font-medium text-ui-text">{{ setting.label }}</h3>
								<Badge v-if="setting.requiresActivation && !licensed" tone="warning">{{ __('Needs a licence') }}</Badge>
								<span v-if="search" class="text-theme-xs text-ui-muted">{{ categoryLabel(setting.category) }}</span>
							</div>
							<p v-if="setting.description" class="mt-1 text-theme-xs text-ui-muted">{{ setting.description }}</p>
						</div>

						<!-- Locked settings stay readable but out of reach, also for the keyboard. -->
						<div :class="['min-w-0', setting.requiresActivation && !licensed ? 'opacity-50' : '']" :inert="(setting.requiresActivation && !licensed) || undefined">
							<SettingField :setting="setting" :settings="draft" @change="change" />
						</div>
					</li>
				</ul>
			</Card>

			<!-- Follows the page down: the settings can run long, and the header is gone by the end of them. On a phone it sits above the tab bar. -->
			<div
				v-if="dirty"
				class="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-(--fd-ui-card-border) bg-(--fd-ui-card-bg) px-5 py-3 shadow-(--fd-ui-dropdown-shadow) sm:bottom-4"
				data-fd-component="save-bar"
			>
				<span class="flex items-center gap-2 text-theme-sm font-medium text-ui-text" role="status">
					<span class="size-2 rounded-full bg-ui-warning" aria-hidden="true" />
					{{ __('Unsaved changes') }}
				</span>
				<div class="flex w-full items-center gap-2 *:flex-1 sm:w-auto sm:*:flex-none">
					<Button variant="outline" size="sm" @click="discard">{{ __('Discard') }}</Button>
					<Button size="sm" icon="save" :loading="save.isLoading.value" @click="draft && save.mutate(draft)">{{ __('Save') }}</Button>
				</div>
			</div>
		</div>
	</div>
</template>
