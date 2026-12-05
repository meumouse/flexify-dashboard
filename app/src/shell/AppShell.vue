<script setup lang="ts">
import { getActivePinia } from 'pinia';
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch, watchEffect } from 'vue';
import { useMediaPickerStore } from '@/composables/useMediaPicker';
import { __ } from '@/core/i18n';
import { CONTENT_MOVED } from '@/composables/topLayer';
import { useMediaQuery } from '@/composables/useMediaQuery';
import { onShellDataStale } from '@/core/shellData';
import { iconOverrideStyles } from '@/shared/menu/iconStyles';
import { COLLAPSED_WIDTH, DEFAULT_WIDTH, clampSidebarWidth, readSidebarWidth, storeSidebarWidth } from '@/shared/menu/sidebarWidth';
import { useSessionStore } from '@/stores/session';
import { MENU_SCRIPT_ID } from '@/shared/menu/read';
import type { MenuPayloadItem } from '@/shared/menu/types';
import CommandPalette from '@/ui/CommandPalette.vue';
import Drawer from '@/ui/Drawer.vue';
import NavigationProgress from '@/ui/NavigationProgress.vue';
import ToastStack from '@/ui/ToastStack.vue';
import AnnouncementBar from './AnnouncementBar.vue';
import AppSidebar from './AppSidebar.vue';
import AppTabBar from './AppTabBar.vue';
import AppTopbar from './AppTopbar.vue';
import ConfirmHost from './ConfirmHost.vue';
import { installScreenHost, onScreenShown, useScreenHost } from './navigation/host';
import NotificationsDrawer from './NotificationsDrawer.vue';
import { fitQueryMonitorPanel } from './queryMonitorPanel';
import { reloadShellData } from './reloadShellData';
import SidebarMenu from './SidebarMenu.vue';
import { refreshAdminMenu, useAdminMenu } from './useAdminMenu';
import { applyColorScheme, useColorScheme } from './useColorScheme';
import { useGlobalSearch } from './useGlobalSearch';
import { useFatalErrors, useWpNotices } from './useNotices';

/**
 * The frame around every wp-admin screen.
 *
 * WordPress keeps rendering the page; the shell moves `#wpcontent` next to its own sidebar and top
 * bar (moving our container is not reading WordPress markup, AGENTS.md section 1). Around it:
 *
 * - desktop (≥1024px): the TailAdmin sidebar, collapsible to a rail, optionally resizable;
 * - tablet (640–1023px): the sidebar becomes a drawer opened from the top bar;
 * - phone (<640px): an app — a bottom tab bar with the main destinations and "More" for the rest.
 *
 * It also hosts the screens of the panel: a link from one to another swaps the screen in place, with
 * no page load (see `navigation/host`).
 */

// The picker brings the media library with it; only a screen that asks for it should pay for that.
const MediaPickerHost = defineAsyncComponent(() => import('./MediaPickerHost.vue'));

const COLLAPSED_KEY = 'fd-menu-minimised';

const session = useSessionStore();
const settings = session.settings as {
	sidebar_resizable?: boolean;
	sidebar_theme?: string;
	disable_search?: boolean;
	disable_instant_navigation?: boolean;
	custom_css?: string;
	external_stylesheets?: string[];
};

applyColorScheme();

const { isDark } = useColorScheme();
const { menu, loading, toggleOpen } = useAdminMenu();
const search = useGlobalSearch(menu);
const wpNotices = useWpNotices();
const fatalErrors = useFatalErrors();
const phone = useMediaQuery('(max-width: 639px)');
const host = useScreenHost();
const mediaPicker = useMediaPickerStore();
// Once asked for, the picker stays: taking it away as it answers would cut its closing short.
const pickerWanted = ref(false);

watch(
	() => mediaPicker.pending,
	(pending) => {
		pickerWanted.value ||= pending !== null;
	},
);
const pinia = getActivePinia();

const readCollapsed = (): boolean => {
	try {
		return window.localStorage.getItem(COLLAPSED_KEY) === '1';
	} catch {
		return false;
	}
};

const collapsed = ref(readCollapsed());
// On unless the site turned it off; a site saved before the option existed gets the default.
const resizable = settings.sidebar_resizable !== false;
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

	if (pinia) {
		// Switched off, links load their pages as ever; the host still draws the bar over the wait.
		stopHosting = installScreenHost({ pinia, adminUrl: session.urls.admin, inPlace: !settings.disable_instant_navigation });
	}
});

let stopHosting: (() => void) | undefined;

// The menu travels with every screen the shell shows: its counters and current item are that request's.
const stopListening = onScreenShown((context) => {
	const payload = context.json[MENU_SCRIPT_ID];

	if (Array.isArray(payload)) {
		refreshAdminMenu(payload as MenuPayloadItem[]);
	}
});

// A screen changed what the menu and the toolbar hold (a plugin switched on or off) and stayed on the page.
const stopReloading = onShellDataStale(() => void reloadShellData());

// A screen was chosen: whatever was open over the page to choose it has done its job.
watch(host.location, () => {
	drawerOpen.value = false;
	moreOpen.value = false;
});

onBeforeUnmount(() => {
	window.removeEventListener('keydown', onKeydown, { capture: true });
	stopHosting?.();
	stopListening();
	stopReloading();
});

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

		<div class="flexify-dashboard-isolation">
			<NavigationProgress :active="host.navigating.value" :label="__('Loading the screen')" />
			<p role="status" class="fd:sr-only">{{ host.announcement.value }}</p>
		</div>

		<div class="flexify-dashboard-layout">
			<div :class="['flexify-dashboard-isolation fd-sidebar-container fd:font-sans', sidebarDark ? 'dark' : '']" :style="sidebarStyle">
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
				<div class="flexify-dashboard-isolation fd-topbar">
					<AppTopbar
						ref="topbar"
						:collapsed="collapsed"
						:search-enabled="searchEnabled"
						:notifications-count="wpNotices.notices.value.length + fatalErrors.errors.value.length"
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

				<div class="fd-body-container fd:font-sans">
					<div id="fd-body-holder" ref="bodyHolder" />
				</div>

				<!-- Room for the tab bar, so the end of the page is not hidden under it. -->
				<div v-if="phone" aria-hidden="true" class="fd:h-[calc(3.5rem+env(safe-area-inset-bottom))] fd:shrink-0" />
			</div>
		</div>

		<div class="flexify-dashboard-isolation fd:font-sans">
			<AppTabBar v-if="phone" :menu="menu" @more="moreOpen = true" />

			<Drawer v-model:open="drawerOpen" :title="__('Menu')" side="left" hide-header>
				<div :class="['fd:h-full', sidebarDark ? 'dark' : '']">
					<AppSidebar :menu="menu" :loading="loading" mobile :dark="sidebarDark" @toggle="toggleOpen" />
				</div>
			</Drawer>

			<Drawer v-model:open="moreOpen" :title="__('Menu')" side="bottom">
				<nav class="fd:px-3 fd:pb-4" :aria-label="__('Admin menu')">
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
				:go="host.navigate"
			/>

			<NotificationsDrawer
				ref="noticesPanel"
				v-model:open="noticesOpen"
				:anchor="topbar?.bell"
				:wp-notices="wpNotices.notices.value"
				@dismiss-wp-notice="wpNotices.dismiss"
			/>

			<ConfirmHost />
			<MediaPickerHost v-if="pickerWanted" />
			<ToastStack />
			<div data-fd-portal />
		</div>
	</div>
</template>
