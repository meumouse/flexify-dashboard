<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watchEffect } from 'vue';
import { __ } from '@/core/i18n';
import { CONTENT_MOVED } from '@/composables/topLayer';
import { useMediaQuery } from '@/composables/useMediaQuery';
import { iconOverrideStyles } from '@/shared/menu/iconStyles';
import { COLLAPSED_WIDTH, DEFAULT_WIDTH, clampSidebarWidth, readSidebarWidth, storeSidebarWidth } from '@/shared/menu/sidebarWidth';
import { useSessionStore } from '@/stores/session';
import CommandPalette from '@/ui/CommandPalette.vue';
import Drawer from '@/ui/Drawer.vue';
import ToastStack from '@/ui/ToastStack.vue';
import AnnouncementBar from './AnnouncementBar.vue';
import AppSidebar from './AppSidebar.vue';
import AppTabBar from './AppTabBar.vue';
import AppTopbar from './AppTopbar.vue';
import ConfirmHost from './ConfirmHost.vue';
import NotificationsDrawer from './NotificationsDrawer.vue';
import { fitQueryMonitorPanel } from './queryMonitorPanel';
import SidebarMenu from './SidebarMenu.vue';
import { useAdminMenu } from './useAdminMenu';
import { applyColorScheme, useColorScheme } from './useColorScheme';
import { useGlobalSearch } from './useGlobalSearch';
import { useWpNotices } from './useNotices';

/**
 * The frame around every wp-admin screen.
 *
 * WordPress keeps rendering the page; the shell moves `#wpcontent` next to its own sidebar and top
 * bar (moving our container is not reading WordPress markup, AGENTS.md section 1). Around it:
 *
 * - desktop (≥1024px): the TailAdmin sidebar, collapsible to a rail, optionally resizable;
 * - tablet (640–1023px): the sidebar becomes a drawer opened from the top bar;
 * - phone (<640px): an app — a bottom tab bar with the main destinations and "More" for the rest.
 */

const COLLAPSED_KEY = 'fd-menu-minimised';

const session = useSessionStore();
const settings = session.settings as { sidebar_resizable?: boolean; sidebar_theme?: string; disable_search?: boolean; custom_css?: string; external_stylesheets?: string[] };

applyColorScheme();

const { isDark } = useColorScheme();
const { menu, loading, toggleOpen } = useAdminMenu();
const search = useGlobalSearch(menu);
const wpNotices = useWpNotices();
const phone = useMediaQuery('(max-width: 639px)');

const readCollapsed = (): boolean => {
	try {
		return window.localStorage.getItem(COLLAPSED_KEY) === '1';
	} catch {
		return false;
	}
};

const collapsed = ref(readCollapsed());
const resizable = settings.sidebar_resizable === true;
const sidebarWidth = ref(resizable ? readSidebarWidth() : DEFAULT_WIDTH);
// Dark unless the site chose to follow the theme; a site saved before the option existed gets the default.
const sidebarDark = computed(() => isDark.value || settings.sidebar_theme !== 'auto');
const searchEnabled = !settings.disable_search;

const drawerOpen = ref(false);
const moreOpen = ref(false);
const searchOpen = ref(false);
const noticesOpen = ref(false);
const topbar = ref<InstanceType<typeof AppTopbar> | null>(null);
const noticesPanel = ref<InstanceType<typeof NotificationsDrawer> | null>(null);

const bodyHolder = ref<HTMLElement | null>(null);

function toggleSidebar(): void {
	collapsed.value = !collapsed.value;

	try {
		window.localStorage.setItem(COLLAPSED_KEY, collapsed.value ? '1' : '0');
	} catch {
		// The choice then lasts for this visit only.
	}
}

/**
 * Ctrl/⌘K opens the palette from anywhere in the admin.
 *
 * WordPress has a command palette of its own on the same shortcut; with both, the second one opened
 * over ours and left it inert. Listening in the capture phase on window runs before WordPress's
 * listener, and stopping the event there makes ours the only one — its search covers the same ground.
 */
function onKeydown(event: KeyboardEvent): void {
	if (searchEnabled && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
		event.preventDefault();
		event.stopPropagation();
		searchOpen.value = !searchOpen.value;
	}
}

onMounted(() => {
	const content = document.getElementById('wpcontent');

	if (content && bodyHolder.value) {
		bodyHolder.value.appendChild(content);
		// Moving an element takes it out of the top layer: a dialog a screen opened with the page
		// (a route such as `#/new`) is left open but no longer modal. Whoever cares is told.
		document.dispatchEvent(new CustomEvent(CONTENT_MOVED));
	}

	document.body.classList.add('fd-body');
	document.documentElement.classList.add('fd-rounded', 'uixp');
	window.addEventListener('keydown', onKeydown, { capture: true });
	fitQueryMonitorPanel();
});

onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown, { capture: true }));

/*
 * The browser paints its own UI (the address bar on Android, the status bar of an installed app) in
 * `theme-color`: it follows the top bar so the app and the system chrome read as one surface.
 */
watchEffect(() => {
	let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');

	if (!meta) {
		meta = document.createElement('meta');
		meta.name = 'theme-color';
		document.head.appendChild(meta);
	}

	meta.content = isDark.value ? '#101828' : '#ffffff';
});

const sidebarStyle = computed(() => ({ width: `${collapsed.value ? COLLAPSED_WIDTH : sidebarWidth.value}px` }));

// What the sidebar takes from the page, for what sits outside the layout and has to leave room for it
// (Query Monitor's panel, see queryMonitorPanel.ts).
watchEffect(() => document.documentElement.style.setProperty('--fd-shell-sidebar-width', sidebarStyle.value.width));
</script>

<template>
	<div class="flexify-dashboard-container" data-fd-component="app-shell">
		<component :is="'style'">:root{font-size:14px}</component>
		<component :is="'style'">{{ iconOverrideStyles(session.urls.plugin) }}</component>
		<component :is="'style'" v-if="settings.custom_css">{{ settings.custom_css }}</component>
		<template v-if="Array.isArray(settings.external_stylesheets)">
			<link v-for="(href, index) in settings.external_stylesheets" :id="`fd-external-${index}-css`" :key="href" rel="stylesheet" :href="href" media="all" />
		</template>

		<div class="flexify-dashboard-layout">
			<div :class="['flexify-dashboard-isolation fd-sidebar-container font-sans', sidebarDark ? 'dark' : '']" :style="sidebarStyle">
				<AppSidebar
					:menu="menu"
					:loading="loading"
					:collapsed="collapsed"
					:dark="sidebarDark"
					:width="sidebarWidth"
					:resizable="resizable"
					@toggle="toggleOpen"
					@resize="(width) => (sidebarWidth = clampSidebarWidth(width))"
					@resize-end="(width) => (sidebarWidth = storeSidebarWidth(width))"
				/>
			</div>

			<div class="fd-right-column">
				<div class="flexify-dashboard-isolation fd-topbar sticky top-0 z-[9]">
					<AppTopbar
						ref="topbar"
						:collapsed="collapsed"
						:search-enabled="searchEnabled"
						:notifications-count="wpNotices.notices.value.length"
						:notifications-open="noticesOpen"
						@toggle-sidebar="toggleSidebar"
						@open-drawer="drawerOpen = true"
						@open-search="searchOpen = true"
						@open-notifications="noticesPanel?.toggle()"
					/>
				</div>

				<div class="flexify-dashboard-isolation">
					<AnnouncementBar @open-panel="noticesOpen = true" />
				</div>

				<div class="fd-body-container font-sans">
					<div id="fd-body-holder" ref="bodyHolder" />
				</div>

				<!-- Room for the tab bar, so the end of the page is not hidden under it. -->
				<div v-if="phone" aria-hidden="true" class="h-[calc(3.5rem+env(safe-area-inset-bottom))] shrink-0" />
			</div>
		</div>

		<div class="flexify-dashboard-isolation font-sans">
			<AppTabBar v-if="phone" :menu="menu" @more="moreOpen = true" />

			<Drawer v-model:open="drawerOpen" :title="__('Menu')" side="left" hide-header>
				<div :class="['h-full', sidebarDark ? 'dark' : '']">
					<AppSidebar :menu="menu" :loading="loading" mobile :dark="sidebarDark" @toggle="toggleOpen" />
				</div>
			</Drawer>

			<Drawer v-model:open="moreOpen" :title="__('Menu')" side="bottom">
				<nav class="px-3 pb-4" :aria-label="__('Admin menu')">
					<SidebarMenu :menu="menu" :loading="loading" @toggle="toggleOpen" />
				</nav>
			</Drawer>

			<CommandPalette
				v-if="searchEnabled"
				v-model:open="searchOpen"
				v-model:query="search.query.value"
				:groups="search.groups.value"
				:loading="search.loading.value"
				:placeholder="__('Search the admin, posts, pages and users…')"
			/>

			<NotificationsDrawer
				ref="noticesPanel"
				v-model:open="noticesOpen"
				:anchor="topbar?.bell"
				:wp-notices="wpNotices.notices.value"
				@dismiss-wp-notice="wpNotices.dismiss"
			/>

			<ConfirmHost />
			<ToastStack />
			<div data-fd-portal />
		</div>
	</div>
</template>
