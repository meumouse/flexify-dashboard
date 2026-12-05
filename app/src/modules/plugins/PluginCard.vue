<script setup lang="ts">
import { computed, ref } from 'vue';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import { useConfirm } from '@/composables/useConfirm';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import DeletingOverlay from '@/ui/DeletingOverlay.vue';
import ExtensionFragment from '@/ui/ExtensionFragment.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import Icon from '@/ui/icons/Icon.vue';
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';
import Switch from '@/ui/Switch.vue';
import PluginIcon from './PluginIcon.vue';
import { usePluginActions } from './api';
import { requirementBadge, siteHost, type Plugin } from './plugins';

/**
 * One installed plugin as a card: its icon and the site it comes from on top, what it does, a
 * notice when a new version is out, the plugins it requires, and at the foot "Manage" (its own links, details, updates, deletion) and the switch that turns it on or
 * off. The card is the grid's list item, so a screen reader still hears "list, N items".
 *
 * While the plugin is being deleted the card says so and takes no other action: its controls go
 * inert until the list drops it, so nothing can switch on or update a plugin whose files are going.
 */

const props = defineProps<{
	plugin: Plugin;
	/** What plugins print in the row under this one on the classic screen (`after_plugin_row`). */
	rowHtml?: string;
	/** What its author adds to the notice of an update (`in_plugin_update_message-{file}`). */
	updateHtml?: string;
}>();

const emit = defineEmits<{ details: [section?: string] }>();

const confirm = useConfirm();
const { activate, deactivate, update, remove, toggleAutoUpdate } = usePluginActions();

const name = computed(() => htmlToText(props.plugin.Name));
const site = computed(() => props.plugin.PluginURI || props.plugin.AuthorURI || '');
const host = computed(() => siteHost(site.value));
const requirements = computed(() => (props.plugin.requires_plugins ?? []).map((required) => ({ slug: required.slug, ...requirementBadge(required) })));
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
		:class="['fd:relative fd:flex fd:min-w-0 fd:flex-col fd:overflow-hidden fd:rounded-2xl fd:border fd:bg-ui-surface fd:transition-colors', deleting ? 'fd:border-ui-danger/40' : 'fd:border-ui-border']"
		:aria-busy="deleting || undefined"
		:data-fd-plugin="plugin.slug"
	>
		<div :class="['fd:flex fd:flex-1 fd:flex-col fd:gap-3 fd:p-5 fd:transition-opacity', deleting ? 'fd:opacity-40 fd:grayscale' : '']" :inert="deleting">
			<div class="fd:flex fd:items-start fd:justify-between fd:gap-3">
				<PluginIcon :src="plugin.icon" :dark-src="plugin.icon_dark" />
				<Link v-if="host" :href="site" target="_blank" muted class="fd:inline-flex fd:min-w-0 fd:items-center fd:gap-1 fd:text-theme-xs">
					<span class="fd:truncate">{{ host }}</span>
					<Icon icon="arrow-up-right" :size="14" />
				</Link>
			</div>

			<div class="fd:min-w-0">
				<h3 class="fd:flex fd:flex-wrap fd:items-center fd:gap-x-2 fd:gap-y-1 fd:text-theme-sm fd:font-semibold fd:text-ui-text">
					<span class="fd:min-w-0 fd:break-words">{{ name }}</span>
					<span class="fd:text-theme-xs fd:font-normal fd:text-ui-muted">{{ plugin.Version }}</span>
				</h3>
			</div>

			<p class="fd:line-clamp-3 fd:text-theme-sm fd:text-ui-muted">{{ htmlToText(plugin.Description) }}</p>

			<Notice v-if="plugin.has_update" tone="warning" data-fd-update>
				<span class="fd:flex fd:flex-wrap fd:items-center fd:justify-between fd:gap-x-3 fd:gap-y-2">
					<span>{{ plugin.new_version ? sprintf(__('Version %s available'), plugin.new_version) : __('Update available') }}</span>
					<Button variant="secondary" size="sm" icon="refresh-cw" class="fd:max-sm:h-11" :loading="update.isLoading.value" :aria-label="sprintf(__('Update %s now'), name)" @click="update.mutate(plugin.slug)">{{ __('Update now') }}</Button>
				</span>
				<ExtensionFragment name="update" :html="updateHtml" class="fd:mt-2" />
			</Notice>

			<ExtensionFragment name="row" :html="rowHtml" class="fd:rounded-xl fd:bg-ui-surface-muted fd:px-3 fd:py-2" />

			<ul v-if="requirements.length" class="fd:mt-auto fd:flex fd:flex-wrap fd:items-center fd:gap-1.5" :aria-label="__('Required plugins')" data-fd-requires>
				<li class="fd:text-theme-xs fd:text-ui-muted" aria-hidden="true">{{ __('Requires') }}</li>
				<li v-for="required in requirements" :key="required.slug" class="fd:min-w-0">
					<Badge :tone="required.tone" class="fd:max-w-full"><span class="fd:truncate">{{ required.label }}</span></Badge>
				</li>
			</ul>
		</div>

		<div :class="['fd:flex fd:items-center fd:justify-between fd:gap-3 fd:border-t fd:border-ui-border fd:px-5 fd:py-3 fd:transition-opacity', deleting ? 'fd:opacity-40' : '']" :inert="deleting">
			<Dropdown :items="menu" :label="sprintf(__('Manage %s'), name)" align="left" sheet @select="onMenu">
				<template #trigger="{ toggle, attrs }">
					<Button variant="ghost" size="sm" icon="cog" class="fd:-ms-2 fd:max-sm:h-11" v-bind="attrs" :aria-label="sprintf(__('Manage %s'), name)" @click="toggle">{{ __('Manage') }}</Button>
				</template>
			</Dropdown>

			<span class="fd:flex fd:items-center fd:gap-2">
				<span class="fd:text-theme-xs fd:text-ui-muted" aria-hidden="true">{{ plugin.active ? __('Active') : __('Inactive') }}</span>
				<Switch :model-value="plugin.active" :label="sprintf(__('%s is active'), name)" :disabled="switching" @update:model-value="setActive" />
			</span>
		</div>

		<DeletingOverlay v-if="deleting" :label="sprintf(__('Deleting %s…'), name)" />
	</li>
</template>
