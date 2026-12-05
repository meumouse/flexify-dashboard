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

	<div class="fd:mt-6 fd:grid fd:gap-6 fd:lg:grid-cols-[20vw_minmax(0,1fr)]">
		<div class="fd:flex fd:flex-col fd:gap-3 fd:sm:flex-row fd:lg:hidden">
			<Select
				:model-value="current.value"
				:options="sectionOptions"
				:aria-label="__('Settings section')"
				class="fd:w-full fd:sm:flex-1"
				@update:model-value="(value: string) => setFilters({ category: value, search: '' })"
			/>
			<SearchBox :model-value="search" :label="__('Search settings')" :delay="0" class="fd:w-full fd:sm:flex-1" @update:model-value="(value: string) => setFilters({ search: value })" />
		</div>

		<Card flush tag="aside" class="fd:sticky fd:top-24 fd:hidden fd:self-start fd:lg:block">
			<div class="fd:border-b fd:border-ui-border fd:p-3">
				<SearchBox :model-value="search" :label="__('Search settings')" :delay="0" @update:model-value="(value: string) => setFilters({ search: value })" />
			</div>
			<div class="fd:max-h-[calc(100dvh-14rem)] fd:relative fd:overflow-y-auto fd:p-2">
				<NavMenu :items="navItems" :active-id="search ? '' : current.value" :label="__('Settings sections')" />
			</div>
		</Card>

		<div class="fd:flex fd:min-w-0 fd:flex-col fd:gap-5">
			<template v-if="!draft">
				<Card v-if="stored.error.value">
					<p class="fd:text-theme-sm fd:text-ui-muted">{{ __('The settings could not be loaded.') }}</p>
				</Card>
				<template v-else>
					<span class="fd:sr-only" role="status">{{ __('Loading the settings') }}</span>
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
				:class="dangerous ? 'fd:border-ui-danger/40' : ''"
				data-fd-settings-list
			>
				<ul class="fd:divide-y fd:divide-ui-border">
					<li v-for="setting in shown" :key="setting.id" class="fd:grid fd:gap-4 fd:p-5 fd:md:grid-cols-[18rem_minmax(0,1fr)]" :data-setting="setting.id">
						<div class="fd:min-w-0">
							<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-2">
								<h3 class="fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ setting.label }}</h3>
								<Badge v-if="setting.requiresActivation && !licensed" tone="warning">{{ __('Needs a licence') }}</Badge>
								<span v-if="search" class="fd:text-theme-xs fd:text-ui-muted">{{ categoryLabel(setting.category) }}</span>
							</div>
							<p v-if="setting.description" class="fd:mt-1 fd:text-theme-xs fd:text-ui-muted">{{ setting.description }}</p>
						</div>

						<!-- Locked settings stay readable but out of reach, also for the keyboard. -->
						<div :class="['fd:min-w-0', setting.requiresActivation && !licensed ? 'fd:opacity-50' : '']" :inert="(setting.requiresActivation && !licensed) || undefined">
							<SettingField :setting="setting" :settings="draft" @change="change" />
						</div>
					</li>
				</ul>
			</Card>

			<!-- Follows the page down: the settings can run long, and the header is gone by the end of them. On a phone it sits above the tab bar. -->
			<div
				v-if="dirty"
				class="fd:sticky fd:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] fd:z-10 fd:flex fd:flex-wrap fd:items-center fd:justify-between fd:gap-3 fd:rounded-2xl fd:border fd:border-(--fd-ui-card-border) fd:bg-(--fd-ui-card-bg) fd:px-5 fd:py-3 fd:shadow-(--fd-ui-dropdown-shadow) fd:sm:bottom-4"
				data-fd-component="save-bar"
			>
				<span class="fd:flex fd:items-center fd:gap-2 fd:text-theme-sm fd:font-medium fd:text-ui-text" role="status">
					<span class="fd:size-2 fd:rounded-full fd:bg-ui-warning" aria-hidden="true" />
					{{ __('Unsaved changes') }}
				</span>
				<div class="fd:flex fd:w-full fd:items-center fd:gap-2 fd:*:flex-1 fd:sm:w-auto fd:sm:*:flex-none">
					<Button variant="outline" size="sm" @click="discard">{{ __('Discard') }}</Button>
					<Button size="sm" icon="save" :loading="save.isLoading.value" @click="draft && save.mutate(draft)">{{ __('Save') }}</Button>
				</div>
			</div>
		</div>
	</div>
</template>
