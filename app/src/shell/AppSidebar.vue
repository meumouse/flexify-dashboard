<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import { filterMenu } from '@/shared/menu/filterMenu';
import { formatUrl } from '@/shared/menu/location';
import { COLLAPSED_WIDTH, DEFAULT_WIDTH, MAX_WIDTH, MIN_WIDTH } from '@/shared/menu/sidebarWidth';
import type { MenuItem } from '@/shared/menu/types';
import { useSessionStore } from '@/stores/session';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Icon from '@/ui/icons/Icon.vue';
import AssetIcon from '@/ui/icons/AssetIcon.vue';
import SidebarMenu from './SidebarMenu.vue';
import { useFavorites } from './useFavorites';

/**
 * The admin sidebar (TailAdmin): logo, favourites, an optional menu filter, the menu and "Visit site".
 *
 * Collapsed it is an icon rail that widens over the content while the pointer rests on it — the
 * narrow layout without hiding where the links go. With `sidebar_resizable`, its edge can be dragged
 * or moved with the arrow keys. In the drawer (`mobile`) it always shows in full.
 */
const props = withDefaults(
	defineProps<{
		menu: MenuItem[];
		loading?: boolean;
		collapsed?: boolean;
		mobile?: boolean;
		/** Drawn dark: picks the dark logo when the site has one. */
		dark?: boolean;
		/** Expanded width, when the edge can be dragged. */
		width?: number;
		resizable?: boolean;
	}>(),
	{ loading: false, collapsed: false, mobile: false, dark: false, width: DEFAULT_WIDTH, resizable: false },
);

const emit = defineEmits<{ toggle: [id: string]; resize: [width: number]; resizeEnd: [width: number] }>();

const session = useSessionStore();
const { favorites, remove } = useFavorites();
const settings = session.settings as { submenu_style?: string; enable_admin_menu_search?: boolean; logo?: string; dark_logo?: string };

const query = ref('');
const hoverExpanded = ref(false);
const dragging = ref(false);
let hoverTimer: ReturnType<typeof setTimeout> | undefined;
let dragStart: { x: number; width: number; rtl: boolean } | null = null;

const minified = computed(() => props.collapsed && !hoverExpanded.value && !props.mobile);
const shown = computed(() => filterMenu(props.menu, query.value));
const logo = computed(() => (props.dark && settings.dark_logo) || settings.logo);
const width = computed(() => (props.mobile ? '100%' : `${minified.value ? COLLAPSED_WIDTH : props.width}px`));

onBeforeUnmount(() => clearTimeout(hoverTimer));

function onEnter(): void {
	// Touch screens have no hover: a tap on the rail must follow the link, not widen the rail.
	if (!props.collapsed || props.mobile || !window.matchMedia?.('(hover: hover)').matches) {
		return;
	}

	clearTimeout(hoverTimer);
	hoverTimer = setTimeout(() => (hoverExpanded.value = true), 120);
}

function onLeave(): void {
	clearTimeout(hoverTimer);

	if (hoverExpanded.value) {
		hoverTimer = setTimeout(() => (hoverExpanded.value = false), 200);
	}
}

const widthAt = (clientX: number) => (dragStart ? dragStart.width + (clientX - dragStart.x) * (dragStart.rtl ? -1 : 1) : props.width);

function startDrag(event: PointerEvent): void {
	const handle = event.currentTarget as HTMLElement;

	event.preventDefault();
	handle.setPointerCapture(event.pointerId);
	dragStart = { x: event.clientX, width: props.width, rtl: getComputedStyle(handle).direction === 'rtl' };
	dragging.value = true;
}

function endDrag(event: PointerEvent): void {
	if (dragStart) {
		emit('resizeEnd', widthAt(event.clientX));
	}

	dragStart = null;
	dragging.value = false;
}

function resizeByKey(event: KeyboardEvent): void {
	const rtl = getComputedStyle(event.currentTarget as HTMLElement).direction === 'rtl';
	const step = event.key === 'ArrowRight' ? 16 : event.key === 'ArrowLeft' ? -16 : 0;

	if (step) {
		event.preventDefault();
		emit('resizeEnd', props.width + (rtl ? -step : step));
	}
}
</script>

<template>
	<aside
		id="fd-menu"
		:class="[
			// shrink-0: the shell's container keeps the rail's width while the rail widens on hover, and a
			// flex item that may shrink is squeezed back into it, cutting the labels instead of overlaying.
			'fd:relative fd:flex fd:h-full fd:shrink-0 fd:max-h-full fd:flex-col fd:overflow-hidden fd:border-e fd:border-gray-200 fd:bg-white fd:dark:border-gray-800 fd:dark:bg-gray-900',
			// The edge follows the pointer while it is dragged; easing it would make it lag behind.
			!mobile && !dragging ? 'fd:motion-safe:transition-[width] fd:motion-safe:duration-300' : '',
		]"
		:style="{ width }"
		@mouseenter="onEnter"
		@mouseleave="onLeave"
	>
		<a :href="session.urls.admin" :class="['fd:flex fd:h-16 fd:shrink-0 fd:items-center fd:gap-2 fd:px-5', minified ? 'fd:justify-center fd:px-0' : '']" :aria-label="__('Dashboard')">
			<img v-if="logo && !minified" :src="logo" alt="" class="fd:h-6" />
			<AssetIcon v-else name="flexify-dashboard" size="1.75rem" class="fd:text-logo fd:dark:text-white" />
		</a>

		<div v-if="favorites.length && !minified" class="fd:mt-2 fd:px-3">
			<p class="fd:px-3 fd:pb-1 fd:text-theme-xs fd:uppercase fd:leading-5 fd:text-gray-400">{{ __('Favourites') }}</p>
			<div class="fd:flex fd:flex-col fd:gap-1">
				<div v-for="favorite in favorites" :key="favorite.url" class="fd:group fd:flex fd:min-h-9 fd:items-center fd:gap-2 fd:rounded-lg fd:ps-3 fd:pe-1 fd:text-theme-sm fd:font-medium fd:text-gray-700 fd:hover:bg-gray-100 fd:dark:text-gray-300 fd:dark:hover:bg-white/5">
					<a :href="formatUrl(favorite.url)" class="fd:flex fd:min-w-0 fd:flex-1 fd:items-center fd:gap-2 fd:py-1.5">
						<AssetIcon :name="favorite.settings?.icon || 'link'" size="1rem" class="fd:text-gray-400" />
						<span class="fd:min-w-0 fd:flex-1 fd:truncate">{{ htmlToText(favorite.settings?.name || favorite.name || '') }}</span>
					</a>
					<IconButton icon="x" :label="__('Remove from favourites')" variant="ghost" size="sm" class="fd:opacity-0 fd:focus-visible:opacity-100 fd:group-hover:opacity-100" @click="remove(favorite.url as string)" />
				</div>
			</div>
		</div>

		<div v-if="settings.enable_admin_menu_search && !minified" class="fd:mt-2 fd:px-3" @keydown.escape="query = ''">
			<Input v-model="query" type="search" size="sm" icon="search" :placeholder="__('Filter the menu')" :aria-label="__('Filter the menu')" />
		</div>

		<nav :class="['fd:custom-scrollbar fd:flex fd:min-h-0 fd:grow fd:flex-col fd:relative fd:overflow-y-auto fd:px-3 fd:pb-16', favorites.length || settings.enable_admin_menu_search ? 'fd:mt-3' : 'fd:mt-6']" :aria-label="__('Admin menu')">
			<p v-if="query && !shown.length" class="fd:px-3 fd:py-6 fd:text-center fd:text-theme-sm fd:text-gray-500 fd:dark:text-gray-400">{{ __('Nothing in the menu matches that.') }}</p>
			<SidebarMenu :menu="shown" :loading="loading" :minified="minified" :submenu-on-hover="settings.submenu_style === 'hover'" @toggle="(id) => emit('toggle', id)" />
		</nav>

		<!-- A separator with a value is the ARIA pattern for a splitter: arrows move it, the value is the width. -->
		<div
			v-if="resizable && !minified && !mobile"
			role="separator"
			tabindex="0"
			aria-orientation="vertical"
			:aria-valuemin="MIN_WIDTH"
			:aria-valuemax="MAX_WIDTH"
			:aria-valuenow="$props.width"
			:aria-label="__('Resize the menu')"
			:class="[
				'fd:absolute fd:inset-y-0 fd:end-0 fd:z-10 fd:w-1.5 fd:cursor-col-resize fd:transition-colors fd:hover:bg-brand-500/30 fd:focus-visible:bg-brand-500/40 fd:focus-visible:outline-hidden',
				dragging ? 'fd:bg-brand-500/40' : '',
			]"
			@pointerdown="startDrag"
			@pointermove="(event) => dragStart && emit('resize', widthAt(event.clientX))"
			@pointerup="endDrag"
			@dblclick="emit('resizeEnd', DEFAULT_WIDTH)"
			@keydown="resizeByKey"
		/>

		<div v-if="!minified" class="fd:shrink-0 fd:border-t fd:border-gray-100 fd:px-3 fd:py-3 fd:dark:border-gray-800">
			<a :href="session.urls.site" class="fd:flex fd:items-center fd:gap-2 fd:rounded-lg fd:px-3 fd:py-2 fd:text-theme-sm fd:text-gray-500 fd:hover:bg-gray-100 fd:dark:text-gray-400 fd:dark:hover:bg-white/5">
				<Icon icon="globe" :size="18" />
				{{ __('Visit site') }}
			</a>
		</div>
	</aside>
</template>
