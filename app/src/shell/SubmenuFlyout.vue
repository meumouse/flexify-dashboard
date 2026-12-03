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
		class="m-0 max-h-[calc(100dvh-1rem)] w-56 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl border border-(--fd-ui-dropdown-border) bg-(--fd-ui-dropdown-bg) p-2 text-ui-text shadow-(--fd-ui-dropdown-shadow) animate-fd-fade-in"
		data-fd-component="submenu-flyout"
	>
		<p class="px-3 py-1 text-theme-xs uppercase leading-5 text-gray-500 dark:text-gray-400" aria-hidden="true">{{ label }}</p>
		<div class="flex flex-col gap-1">
			<a
				v-for="{ entry, name, active } in pages"
				:key="entry.id"
				:href="formatUrl(entry.url)"
				:target="entry.settings?.open_new ? '_blank' : undefined"
				:aria-current="active ? 'page' : undefined"
				:class="[
					'flex min-h-9 items-center gap-2 rounded-lg px-3 py-1.5 text-theme-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ui-primary',
					active ? 'bg-brand-50 text-brand-600 dark:bg-brand-500/[0.12] dark:text-brand-400' : 'text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5',
				]"
			>
				<span class="min-w-0 flex-1 truncate">{{ name }}</span>
				<span v-if="badge(entry.notifications)" class="inline-flex h-5 min-w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 px-2 text-theme-xs font-medium leading-none text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
					{{ badge(entry.notifications) }}
				</span>
			</a>
		</div>
	</div>
</template>
