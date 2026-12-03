<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import { isItemActive } from '@/shared/menu/active';
import { formatUrl } from '@/shared/menu/location';
import type { MenuItem, SubMenuItem } from '@/shared/menu/types';
import IconButton from '@/ui/IconButton.vue';
import Icon from '@/ui/icons/Icon.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Tooltip from '@/ui/Tooltip.vue';
import MenuIcon from './MenuIcon.vue';
import SubmenuFlyout from './SubmenuFlyout.vue';
import { useFavorites } from './useFavorites';

/**
 * The rows of the admin menu: top-level items with their notification bubble, submenus that open
 * under the current item or on request, and the star that pins a row to the favourites. An item whose
 * submenu is closed shows its pages in a panel beside the sidebar while hovered or focused.
 *
 * Used by the desktop sidebar, the drawer and the phone's "More" sheet, so the three always show the
 * same menu. `minified` draws the icon rail of a collapsed sidebar: icons only, the name in a tooltip
 * and in the accessible name.
 */
const props = withDefaults(
	defineProps<{
		menu: MenuItem[];
		loading?: boolean;
		minified?: boolean;
		/** Submenus never open under their item, only in the panel beside it (setting `submenu_style: hover`). */
		submenuOnHover?: boolean;
	}>(),
	{ loading: false, minified: false, submenuOnHover: false },
);

const emit = defineEmits<{ toggle: [id: string] }>();

const { add, isFavorite } = useFavorites();

const name = (item: MenuItem | SubMenuItem) => htmlToText(item.settings?.name || item.name || '');

const rows = computed(() =>
	props.menu.map((item) => {
		const active = item.type !== 'separator' && isItemActive(item);
		const hasSubmenu = Boolean(item.submenu?.length) && !props.submenuOnHover;
		const expanded = hasSubmenu && (item.open || active);

		return {
			item,
			active,
			hasSubmenu,
			expanded,
			hasFlyout: Boolean(item.submenu?.length) && !expanded,
			children: (item.submenu ?? []).map((entry) => ({ entry, active: isItemActive(entry) })),
		};
	}),
);

/** Time the pointer rests on a row before its pages show, and has to come back after leaving (ms). */
const FLYOUT_SHOW_DELAY = 150;
const FLYOUT_HIDE_DELAY = 200;

/** The item whose pages are shown beside the sidebar, and the row they are anchored to. */
const flyout = ref<{ id: string; anchor: HTMLElement } | null>(null);
let flyoutTimer: ReturnType<typeof setTimeout> | undefined;

function showFlyout(id: string, anchor: HTMLElement, delay: number): void {
	clearTimeout(flyoutTimer);
	flyoutTimer = setTimeout(() => (flyout.value = { id, anchor }), delay);
}

function hideFlyout(delay: number): void {
	clearTimeout(flyoutTimer);
	flyoutTimer = setTimeout(() => (flyout.value = null), delay);
}

function onRowEnter(event: PointerEvent, id: string): void {
	// A touch has no hover: the tap follows the link, and the submenu opens with its button.
	if (event.pointerType !== 'touch') {
		showFlyout(id, event.currentTarget as HTMLElement, FLYOUT_SHOW_DELAY);
	}
}

function onRowFocus(event: FocusEvent, id: string): void {
	// Keyboard focus only: a click focuses the link too, on its way to another page.
	if ((event.target as HTMLElement).matches(':focus-visible')) {
		showFlyout(id, event.currentTarget as HTMLElement, 0);
	}
}

function onRowBlur(event: FocusEvent): void {
	// The panel is inside the row: focus moving into it has not left.
	if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) {
		hideFlyout(0);
	}
}

function onRowKeydown(event: KeyboardEvent): void {
	if (event.key === 'Escape') {
		hideFlyout(0);
	}
}

onBeforeUnmount(() => clearTimeout(flyoutTimer));

const rowClass = (active: boolean) => [
	'group relative flex min-h-10 w-full items-center gap-1 rounded-lg text-theme-sm font-medium transition-colors duration-150',
	active ? 'active bg-brand-50 text-brand-600 dark:bg-brand-500/[0.12] dark:text-brand-400' : 'text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5',
];

const iconClass = 'text-gray-500 transition-colors group-hover:text-gray-700 group-[.active]:text-brand-600 dark:text-gray-400 dark:group-hover:text-gray-300 dark:group-[.active]:text-brand-400';

const badge = (count?: number | null) => (Number(count) > 99 ? '99+' : Number(count) > 0 ? String(count) : '');
</script>

<template>
	<div class="flex flex-col gap-1" data-fd-component="sidebar-menu">
		<template v-if="loading && !menu.length">
			<Skeleton v-for="index in 6" :key="index" height="2.5rem" rounded="control" />
		</template>

		<template v-for="{ item, active, hasSubmenu, expanded, hasFlyout, children } in rows" :key="item.id">
			<template v-if="item.type === 'separator'">
				<p v-if="item.settings?.name && !minified" :id="item.id" class="mb-2 mt-4 px-3 text-theme-xs uppercase leading-5 text-gray-400">{{ item.settings.name }}</p>
				<hr v-else :id="item.id" class="my-2 w-full border-t border-gray-100 dark:border-gray-800" />
			</template>

			<Tooltip v-else-if="minified" :text="name(item)" placement="right" :describe="false">
				<a
					:href="formatUrl(item.url)"
					:aria-label="name(item)"
					:aria-current="active ? 'page' : undefined"
					:class="[rowClass(active), 'h-11 justify-center']"
				>
					<span :class="iconClass"><MenuIcon :item="item" /></span>
					<span v-if="badge(item.notifications)" class="absolute end-1.5 top-1 size-2 rounded-full bg-error-500" aria-hidden="true" />
				</a>
			</Tooltip>

			<div
				v-else
				class="relative"
				v-on="
					hasFlyout
						? {
								pointerenter: (event: PointerEvent) => onRowEnter(event, item.id),
								pointerleave: () => hideFlyout(FLYOUT_HIDE_DELAY),
								focusin: (event: FocusEvent) => onRowFocus(event, item.id),
								focusout: onRowBlur,
								keydown: onRowKeydown,
							}
						: {}
				"
			>
				<!-- The link and the row's buttons are siblings: a button inside a link is two controls in one. -->
				<div :class="[rowClass(active), 'pe-1']">
					<a
						:id="item.id"
						:href="formatUrl(item.url)"
						:target="item.settings?.open_new ? '_blank' : undefined"
						:aria-current="active && !expanded ? 'page' : undefined"
						class="flex min-h-10 min-w-0 flex-1 items-center gap-3 rounded-lg py-2 ps-3 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ui-primary"
					>
						<span :class="iconClass"><MenuIcon :item="item" /></span>
						<span class="min-w-0 flex-1 leading-5">{{ name(item) }}</span>
						<span v-if="badge(item.notifications)" class="inline-flex h-5 min-w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 px-2 text-theme-xs font-medium leading-none text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
							{{ badge(item.notifications) }}
						</span>
					</a>
					<IconButton
						v-if="!isFavorite(item.url)"
						icon="star"
						:label="sprintf(__('Add %s to favourites'), name(item))"
						variant="ghost"
						size="sm"
						class="shrink-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100 max-lg:hidden"
						@click="add(item)"
					/>
					<IconButton
						v-if="hasSubmenu"
						icon="chevron-down"
						:label="sprintf(expanded ? __('Collapse %s') : __('Expand %s'), name(item))"
						:aria-expanded="expanded"
						variant="ghost"
						size="sm"
						:class="['shrink-0 transition-transform duration-200', expanded ? 'rotate-180' : '']"
						@click="emit('toggle', item.id)"
					/>
					<!-- Hover style: nothing to press, the arrow only says there are pages and where they open. -->
					<span v-else-if="hasFlyout" class="flex size-8 shrink-0 items-center justify-center text-gray-500 rtl:rotate-180 dark:text-gray-400" aria-hidden="true" data-fd-submenu-arrow>
						<Icon icon="chevron-right" :size="16" />
					</span>
				</div>

				<SubmenuFlyout v-if="hasFlyout && flyout?.id === item.id" :item="item" :anchor="flyout.anchor" />

				<div v-if="expanded" class="mb-2 ms-11 mt-1 flex flex-col gap-1">
					<div v-for="{ entry, active: current } in children" :key="entry.id" :class="[rowClass(current), 'pe-1']">
						<a
							:href="formatUrl(entry.url)"
							:target="entry.settings?.open_new ? '_blank' : undefined"
							:aria-current="current ? 'page' : undefined"
							class="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-lg px-3 py-1.5 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ui-primary"
						>
							<span class="min-w-0 flex-1 truncate">{{ name(entry) }}</span>
							<span v-if="badge(entry.notifications)" class="inline-flex h-5 min-w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 px-2 text-theme-xs font-medium leading-none text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
								{{ badge(entry.notifications) }}
							</span>
						</a>
						<IconButton
							v-if="!isFavorite(entry.url)"
							icon="star"
							:label="sprintf(__('Add %s to favourites'), name(entry))"
							variant="ghost"
							size="sm"
							class="shrink-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100 max-lg:hidden"
							@click="add(entry)"
						/>
					</div>
				</div>
			</div>
		</template>
	</div>
</template>
