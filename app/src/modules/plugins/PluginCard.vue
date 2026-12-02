<script setup lang="ts">
import { computed, ref } from 'vue';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import { useConfirm } from '@/composables/useConfirm';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import Icon from '@/ui/icons/Icon.vue';
import Link from '@/ui/Link.vue';
import Spinner from '@/ui/Spinner.vue';
import Switch from '@/ui/Switch.vue';
import PluginIcon from './PluginIcon.vue';
import { usePluginActions } from './api';
import { siteHost, type Plugin } from './plugins';

/**
 * One installed plugin as a card: its icon and the site it comes from on top, what it does, and at
 * the foot "Manage" (its own links, details, updates, deletion) and the switch that turns it on or
 * off. The card is the grid's list item, so a screen reader still hears "list, N items".
 *
 * While the plugin is being deleted the card says so and takes no other action: its controls go
 * inert until the list drops it, so nothing can switch on or update a plugin whose files are going.
 */

const props = defineProps<{ plugin: Plugin }>();

const emit = defineEmits<{ details: [section?: string] }>();

const confirm = useConfirm();
const { activate, deactivate, update, remove, toggleAutoUpdate } = usePluginActions();

const name = computed(() => htmlToText(props.plugin.Name));
const site = computed(() => props.plugin.PluginURI || props.plugin.AuthorURI || '');
const host = computed(() => siteHost(site.value));
const switching = computed(() => activate.isLoading.value || deactivate.isLoading.value);
/** Set from the confirmation until the card leaves the list; a failed delete gives the card back. */
const deleting = ref(false);

/** The plugin's own links (Settings, Docs) come first: they are what "manage" means for most. */
const menu = computed<DropdownItem[]>(() => [
	...(props.plugin.action_links ?? []).map((link, index) => ({
		id: `link-${index}`,
		label: htmlToText(link.label),
		icon: 'cog',
		href: link.url,
		newTab: Boolean(link.external),
	})),
	// The links it adds beside its version on the classic screen (Docs, Support).
	...(props.plugin.row_meta ?? []).map((link, index) => ({
		id: `meta-${index}`,
		label: htmlToText(link.label),
		icon: link.external ? 'arrow-up-right' : 'link',
		href: link.url,
		newTab: Boolean(link.external),
	})),
	...(props.plugin.has_update ? [{ id: 'update', label: props.plugin.new_version ? sprintf(__('Update to %s'), props.plugin.new_version) : __('Update'), icon: 'refresh-cw' }] : []),
	...(props.plugin.details_slug ? [{ id: 'details', label: __('View details'), icon: 'info-circle' }] : []),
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
	} else if (id === 'update') {
		update.mutate(props.plugin.slug);
	} else if (id === 'auto-update') {
		toggleAutoUpdate.mutate(props.plugin.slug);
	} else if (id === 'delete') {
		const confirmed = await confirm({
			title: __('Delete this plugin?'),
			message: sprintf(__('%s and its files are removed from the site. Anything it stored in the database may stay behind.'), name.value),
			confirmLabel: __('Delete'),
			danger: true,
		});

		if (!confirmed) {
			return;
		}

		deleting.value = true;

		try {
			await remove.mutateAsync(props.plugin.slug);
		} catch {
			// The action already said what went wrong.
			deleting.value = false;
		}
	}
}

function setActive(active: boolean): void {
	(active ? activate : deactivate).mutate(props.plugin.slug);
}
</script>

<template>
	<li
		:class="['relative flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-ui-surface transition-colors', deleting ? 'border-ui-danger/40' : 'border-ui-border']"
		:aria-busy="deleting || undefined"
		:data-fd-plugin="plugin.slug"
	>
		<div :class="['flex flex-1 flex-col gap-3 p-5 transition-opacity', deleting ? 'opacity-40 grayscale' : '']" :inert="deleting">
			<div class="flex items-start justify-between gap-3">
				<PluginIcon :src="plugin.icon" />
				<Link v-if="host" :href="site" target="_blank" muted class="inline-flex min-w-0 items-center gap-1 text-theme-xs">
					<span class="truncate">{{ host }}</span>
					<Icon icon="arrow-up-right" :size="14" />
				</Link>
			</div>

			<div class="min-w-0">
				<h3 class="flex flex-wrap items-center gap-x-2 gap-y-1 text-theme-sm font-semibold text-ui-text">
					<span class="min-w-0 break-words">{{ name }}</span>
					<span class="text-theme-xs font-normal text-ui-muted">{{ plugin.Version }}</span>
				</h3>
				<p v-if="plugin.has_update" class="mt-1">
					<Badge tone="warning">{{ plugin.new_version ? sprintf(__('Version %s available'), plugin.new_version) : __('Update available') }}</Badge>
				</p>
			</div>

			<p class="line-clamp-3 text-theme-sm text-ui-muted">{{ htmlToText(plugin.Description) }}</p>
		</div>

		<div :class="['flex items-center justify-between gap-3 border-t border-ui-border px-5 py-3 transition-opacity', deleting ? 'opacity-40' : '']" :inert="deleting">
			<Dropdown :items="menu" :label="sprintf(__('Manage %s'), name)" align="left" sheet @select="onMenu">
				<template #trigger="{ toggle, attrs }">
					<Button variant="ghost" size="sm" icon="cog" class="-ms-2 max-sm:h-11" v-bind="attrs" :aria-label="sprintf(__('Manage %s'), name)" @click="toggle">{{ __('Manage') }}</Button>
				</template>
			</Dropdown>

			<span class="flex items-center gap-2">
				<span class="text-theme-xs text-ui-muted" aria-hidden="true">{{ plugin.active ? __('Active') : __('Inactive') }}</span>
				<Switch :model-value="plugin.active" :label="sprintf(__('%s is active'), name)" :disabled="switching" @update:model-value="setActive" />
			</span>
		</div>

		<template v-if="deleting">
			<span class="fd-plugin-deleting absolute inset-x-0 top-0 h-1 overflow-hidden bg-ui-danger/15" aria-hidden="true">
				<span class="block h-full w-1/3 bg-ui-danger" />
			</span>
			<div class="absolute inset-0 flex items-center justify-center" role="status">
				<span class="flex items-center gap-2 rounded-full border border-ui-border bg-ui-surface px-4 py-2 text-theme-sm font-medium text-ui-danger shadow-sm">
					<Spinner :size="16" />
					{{ sprintf(__('Deleting %s…'), name) }}
				</span>
			</div>
		</template>
	</li>
</template>

<style scoped>
/* A stripe runs along the top of the card while its files are removed. */
.fd-plugin-deleting > span {
	animation: fd-plugin-deleting 1.1s ease-in-out infinite;
}

@keyframes fd-plugin-deleting {
	from {
		translate: -100% 0;
	}

	to {
		translate: 300% 0;
	}
}

@media (prefers-reduced-motion: reduce) {
	.fd-plugin-deleting > span {
		width: 100%;
		animation: none;
		opacity: 0.6;
	}
}
</style>
