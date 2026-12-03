<script setup lang="ts">
import { computed } from 'vue';
import { liveBootJson } from '@/core/boot';
import { __ } from '@/core/i18n';
import { BAR_BOXICONS, BAR_SCRIPT_ID, parseBar, type Bar, type BarItem } from '@/shared/menu/bar';
import Dropdown from '@/ui/Dropdown.vue';
import Icon from '@/ui/icons/Icon.vue';

/**
 * The WordPress toolbar, drawn from the nodes `AdminBar` (PHP) read from `WP_Admin_Bar` — never the
 * native toolbar markup moved into the page. Items keep their WordPress id and classes, so a plugin
 * that paints its own icon from CSS (`.ab-icon`) still finds it.
 *
 * The id and the classes sit on a wrapper, where WordPress puts them on the `<li>`, and not on the
 * link or the button. Some plugins redraw their menu in the browser into that element — Query
 * Monitor replaces its whole content with an `a.ab-item` and an `.ab-sub-wrapper` list. On a wrapper
 * that markup replaces our trigger and stands on its own (styles/wp-toolbar.css); on the button it
 * ended up as a link and an open list inside a button, spread across the top bar.
 *
 * Each wrapper names its own anchor (`--fd-bar-anchor`), so a redrawn submenu can be placed below its
 * item with `position: fixed` instead of being clipped by the bar's horizontal scroll.
 */
// The toolbar is the request's: "Edit", "View" and the counters follow the screen the shell shows.
const payload = liveBootJson<Bar | null>(BAR_SCRIPT_ID, null);
const items = computed(() => {
	const bar = parseBar(payload.value);

	return [...bar.primary, ...bar.secondary];
});

const itemClass = 'flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-theme-sm text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-800 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-gray-200';

const children = (item: BarItem) => item.children.map((child) => ({ id: child.id, label: child.label || child.id, href: child.href || undefined, newTab: child.target === '_blank' }));
</script>

<template>
	<nav v-if="items.length" id="fd-wpadminbar" class="flex flex-row items-center gap-1 font-sans" :aria-label="__('WordPress toolbar')">
		<div
			v-for="(item, index) in items"
			:id="item.id"
			:key="item.id"
			:class="['fd-bar-item relative flex shrink-0', ...item.classes]"
			:style="{ '--fd-bar-anchor': `--fd-bar-${index}` }"
		>
			<Dropdown v-if="item.children.length" :items="children(item)" :label="item.label || item.tooltip || item.id" align="left">
				<template #trigger="{ toggle, attrs }">
					<button type="button" :class="itemClass" v-bind="attrs" @click="toggle">
						<Icon v-if="BAR_BOXICONS[item.id]" :icon="BAR_BOXICONS[item.id]!" :size="18" />
						<span v-else class="ab-icon" aria-hidden="true" />
						<span v-if="item.count === null" class="ab-label max-w-32 truncate">{{ item.label }}</span>
						<Icon icon="chevron-down" :size="14" class="text-gray-400" />
					</button>
				</template>
			</Dropdown>
			<component
				:is="item.href ? 'a' : 'span'"
				v-else
				:href="item.href || undefined"
				:target="item.target || undefined"
				:rel="item.target === '_blank' ? 'noopener noreferrer' : undefined"
				:class="itemClass"
				:aria-label="item.count !== null ? `${item.tooltip || item.label} (${item.count})` : undefined"
			>
				<Icon v-if="BAR_BOXICONS[item.id]" :icon="BAR_BOXICONS[item.id]!" :size="18" />
				<span v-else class="ab-icon" aria-hidden="true" />
				<span v-if="item.count === null" class="ab-label max-w-32 truncate">{{ item.label }}</span>
				<!-- A count of zero draws no bubble, the way WordPress hides one with count-0. -->
				<span v-else-if="item.count > 0" class="ab-label inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-50 px-1.5 text-theme-xs font-medium text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">{{ item.count }}</span>
			</component>
		</div>
	</nav>
</template>
