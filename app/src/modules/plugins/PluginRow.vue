<script setup lang="ts">
import { computed } from 'vue';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import { useConfirm } from '@/composables/useConfirm';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import Link from '@/ui/Link.vue';
import Switch from '@/ui/Switch.vue';
import PluginIcon from './PluginIcon.vue';
import { usePluginActions } from './api';
import type { Plugin } from './plugins';

/**
 * One installed plugin, with what the legacy table shows: its icon, the links it adds (Settings,
 * Docs), "View details", and the actions. On a phone the actions go under the text.
 */

const props = defineProps<{ plugin: Plugin }>();

const emit = defineEmits<{ details: [section?: string] }>();

const confirm = useConfirm();
const { activate, deactivate, update, remove, toggleAutoUpdate } = usePluginActions();

const name = computed(() => htmlToText(props.plugin.Name));
const author = computed(() => htmlToText(props.plugin.Author));
const busy = computed(() => [activate, deactivate, remove].some((mutation) => mutation.isLoading.value));

const menu = computed<DropdownItem[]>(() => [
	...(props.plugin.details_slug ? [{ id: 'details', label: __('View details'), icon: 'info-circle' }] : []),
	...(props.plugin.PluginURI ? [{ id: 'site', label: __('Visit plugin site'), icon: 'arrow-up-right', href: props.plugin.PluginURI, newTab: true }] : []),
	{
		id: 'auto-update',
		label: props.plugin.auto_update_enabled ? __('Disable auto-updates') : __('Enable auto-updates'),
		icon: props.plugin.auto_update_enabled ? 'toggle-right' : 'toggle-left',
	},
	{ id: 'separator', label: '', separator: true },
	// An active plugin is running: it is switched off before it can go.
	{ id: 'delete', label: __('Delete'), icon: 'trash', danger: true, disabled: props.plugin.active },
]);

async function onMenu(id: string): Promise<void> {
	if (id === 'details') {
		emit('details');
	} else if (id === 'auto-update') {
		toggleAutoUpdate.mutate(props.plugin.slug);
	} else if (id === 'delete') {
		const confirmed = await confirm({
			title: __('Delete this plugin?'),
			message: sprintf(__('%s and its files are removed from the site. Anything it stored in the database may stay behind.'), name.value),
			confirmLabel: __('Delete'),
			danger: true,
		});

		if (confirmed) {
			remove.mutate(props.plugin.slug);
		}
	}
}

const linkTarget = (external?: boolean) => (external ? '_blank' : undefined);
</script>

<template>
	<li class="flex flex-wrap items-start gap-4 p-4" :data-fd-plugin="plugin.slug">
		<PluginIcon :src="plugin.icon" class="max-sm:hidden" />

		<div class="w-full min-w-0 sm:w-auto sm:flex-1">
			<div class="mb-1 flex flex-wrap items-center gap-2">
				<h3 class="text-theme-sm font-semibold text-ui-text">{{ name }}</h3>
				<span class="text-theme-xs text-ui-muted">{{ plugin.Version }}</span>
				<Badge v-if="plugin.active" tone="success">{{ __('Active') }}</Badge>
				<Badge v-if="plugin.has_update" tone="warning">
					{{ plugin.new_version ? sprintf(__('Version %s available'), plugin.new_version) : __('Update available') }}
				</Badge>
			</div>

			<p v-if="plugin.action_links?.length" class="mb-1 flex flex-wrap gap-x-3 gap-y-1 text-theme-xs">
				<Link v-for="link in plugin.action_links" :key="`${link.url}-${link.label}`" :href="link.url" :target="linkTarget(link.external)">{{ htmlToText(link.label) }}</Link>
			</p>

			<p class="line-clamp-2 text-theme-xs text-ui-muted">{{ htmlToText(plugin.Description) }}</p>

			<p class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-theme-xs text-ui-muted">
				<Link v-if="plugin.AuthorURI" :href="plugin.AuthorURI" target="_blank" muted>{{ sprintf(__('By %s'), author) }}</Link>
				<span v-else>{{ sprintf(__('By %s'), author) }}</span>

				<button v-if="plugin.details_slug" type="button" class="text-(--fd-ui-link-color) hover:underline focus-visible:outline-2 focus-visible:outline-ui-primary" @click="emit('details')">
					{{ __('View details') }}
				</button>
				<Link v-else-if="plugin.PluginURI" :href="plugin.PluginURI" target="_blank">{{ __('Visit plugin site') }}</Link>

				<button
					v-if="plugin.has_update && plugin.details_slug && plugin.new_version"
					type="button"
					class="text-(--fd-ui-link-color) hover:underline focus-visible:outline-2 focus-visible:outline-ui-primary"
					@click="emit('details', 'changelog')"
				>
					{{ sprintf(__('View version %s details'), plugin.new_version) }}
				</button>

				<Link v-for="link in plugin.row_meta ?? []" :key="`${link.url}-${link.label}`" :href="link.url" :target="linkTarget(link.external)">{{ htmlToText(link.label) }}</Link>
			</p>
		</div>

		<div class="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto">
			<span class="flex items-center gap-2 max-lg:hidden">
				<span class="text-theme-xs text-ui-muted" aria-hidden="true">{{ __('Auto-update') }}</span>
				<Switch
					:model-value="plugin.auto_update_enabled"
					:label="sprintf(__('Automatic updates for %s'), name)"
					:disabled="toggleAutoUpdate.isLoading.value"
					@update:model-value="toggleAutoUpdate.mutate(plugin.slug)"
				/>
			</span>
			<Button v-if="plugin.has_update" size="sm" icon="refresh-cw" class="max-sm:h-11" :loading="update.isLoading.value" @click="update.mutate(plugin.slug)">{{ __('Update') }}</Button>
			<Button v-if="plugin.active" variant="outline" size="sm" class="max-sm:h-11" :loading="busy" @click="deactivate.mutate(plugin.slug)">{{ __('Deactivate') }}</Button>
			<Button v-else variant="outline" size="sm" class="max-sm:h-11" :loading="busy" @click="activate.mutate(plugin.slug)">{{ __('Activate') }}</Button>
			<Dropdown :items="menu" :label="sprintf(__('Actions for %s'), name)" sheet class="ms-auto sm:ms-0" @select="onMenu" />
		</div>
	</li>
</template>
