<script setup lang="ts">
import { computed, ref, toRef } from 'vue';
import { useAnchoredPopover } from '@/composables/useAnchoredPopover';
import { htmlToText } from '@/core/html';
import { isItemActive } from '@/shared/menu/active';
import { formatUrl } from '@/shared/menu/location';
import type { MenuItem } from '@/shared/menu/types';

/**
 * The pages of a menu item, in a panel beside the sidebar: what a closed item shows while the pointer
 * rests on it or the keyboard is in it, so a page two levels down is one move away.
 *
 * It is a `popover="manual"`: the sidebar clips its overflow, and only the top layer gets out of it.
 * Who opens and closes it is the menu, which renders it inside the item's row — pointer and focus on
 * the panel then still count as being on the row.
 */
const props = defineProps<{
	/** The menu item whose pages are listed. */
	item: MenuItem;
	/** The item's row, which the panel opens beside. */
	anchor: HTMLElement | null;
}>();

const panel = ref<HTMLElement | null>(null);

// Past the sidebar's own padding and the scrollbar a long menu adds, so the panel sits outside the edge.
useAnchoredPopover(toRef(props, 'anchor'), panel, ref(true), { placement: 'inline-end', gap: 24 });

const label = computed(() => htmlToText(props.item.settings?.name || props.item.name || ''));
const pages = computed(() => (props.item.submenu ?? []).map((entry) => ({ entry, name: htmlToText(entry.settings?.name || entry.name || ''), active: isItemActive(entry) })));

const badge = (count?: number | null) => (Number(count) > 99 ? '99+' : Number(count) > 0 ? String(count) : '');
</script>

<template>
	<div
		ref="panel"
		popover="manual"
		role="group"
		:aria-label="label"
		class="fd:m-0 fd:max-h-[calc(100dvh-1rem)] fd:w-56 fd:max-w-[calc(100vw-1.5rem)] fd:fixed fd:overflow-y-auto fd:rounded-2xl fd:border fd:border-(--fd-ui-dropdown-border) fd:bg-(--fd-ui-dropdown-bg) fd:p-2 fd:text-ui-text fd:shadow-(--fd-ui-dropdown-shadow) fd:animate-fd-fade-in"
		data-fd-component="submenu-flyout"
	>
		<p class="fd:px-3 fd:py-1 fd:text-theme-xs fd:uppercase fd:leading-5 fd:text-gray-500 fd:dark:text-gray-400" aria-hidden="true">{{ label }}</p>
		<div class="fd:flex fd:flex-col fd:gap-1">
			<a
				v-for="{ entry, name, active } in pages"
				:key="entry.id"
				:href="formatUrl(entry.url)"
				:target="entry.settings?.open_new ? '_blank' : undefined"
				:aria-current="active ? 'page' : undefined"
				:class="[
					'fd:flex fd:min-h-9 fd:items-center fd:gap-2 fd:rounded-lg fd:px-3 fd:py-1.5 fd:text-theme-sm fd:font-medium fd:transition-colors fd:duration-150 fd:focus-visible:outline-2 fd:focus-visible:outline-offset-[-2px] fd:focus-visible:outline-ui-primary',
					active ? 'fd:bg-brand-50 fd:text-brand-600 fd:dark:bg-brand-500/[0.12] fd:dark:text-brand-400' : 'fd:text-gray-700 fd:hover:bg-gray-100 fd:dark:text-gray-300 fd:dark:hover:bg-white/5',
				]"
			>
				<span class="fd:min-w-0 fd:flex-1 fd:truncate">{{ name }}</span>
				<span v-if="badge(entry.notifications)" class="fd:inline-flex fd:h-5 fd:min-w-6 fd:shrink-0 fd:items-center fd:justify-center fd:rounded-full fd:bg-brand-50 fd:px-2 fd:text-theme-xs fd:font-medium fd:leading-none fd:text-brand-600 fd:dark:bg-brand-500/15 fd:dark:text-brand-400">
					{{ badge(entry.notifications) }}
				</span>
			</a>
		</div>
	</div>
</template>
