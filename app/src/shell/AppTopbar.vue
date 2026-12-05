<script setup lang="ts">
import { computed, ref } from 'vue';
import { liveBootJson } from '@/core/boot';
import { __, sprintf } from '@/core/i18n';
import { SCREEN_SCRIPT_ID, parseScreen } from '@/shared/wp/screen';
import { useSessionStore } from '@/stores/session';
import Avatar from '@/ui/Avatar.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import IconButton from '@/ui/IconButton.vue';
import Tooltip from '@/ui/Tooltip.vue';
import Icon from '@/ui/icons/Icon.vue';
import ScreenHelp from './ScreenHelp.vue';
import { useColorScheme } from './useColorScheme';
import WpToolbar from './WpToolbar.vue';

/**
 * The top bar (TailAdmin): collapse the sidebar or open it as a drawer, search (⌘K), the WordPress
 * toolbar, notifications, the colour scheme and the user menu.
 *
 * On a phone it keeps only what fits a thumb's reach — search, notifications, the avatar — and the
 * WordPress toolbar scrolls sideways inside its own strip instead of widening the page.
 */
const props = defineProps<{
	collapsed: boolean;
	searchEnabled: boolean;
	notificationsCount: number;
	notificationsOpen?: boolean;
}>();

/** What the bell's badge shows: the count, capped so it fits the dot. */
const badge = computed(() => (props.notificationsCount > 9 ? '9+' : String(props.notificationsCount)));

/**
 * The bell's name carries the badge's own text, outside parentheses: a voice user says what they
 * see ("Notifications 9"), and a name in parentheses is dropped when matched against the visible text
 * (WCAG 2.5.3, the rule axe checks).
 */
const bellLabel = computed(() => (props.notificationsCount ? sprintf(__('Notifications: %s'), badge.value) : __('Notifications')));

const emit = defineEmits<{ toggleSidebar: []; openDrawer: []; openSearch: []; openNotifications: [] }>();

/** The bell, which the notifications panel hangs from on wider screens. */
const bell = ref<HTMLButtonElement | null>(null);

defineExpose({ bell });

const session = useSessionStore();
const { isDark, forced, setColorScheme } = useColorScheme();

/** Macs show the command key, everything else shows Ctrl. */
const shortcut = /mac/i.test(navigator.platform) ? '⌘K' : 'Ctrl K';

/**
 * The wp-admin screen on the page, when the panel replaced one: its help and the way back to it.
 * Live, because the shell swaps the screen without the top bar going anywhere.
 */
const screenData = liveBootJson<unknown>(SCREEN_SCRIPT_ID, null);
const screen = computed(() => parseScreen(screenData.value));
const helpOpen = ref(false);

const screenLinks = computed<DropdownItem[]>(() => [
	...(screen.value.help.tabs.length ? [{ id: 'help', label: __('Help for this screen'), icon: 'help-circle' }] : []),
	...(screen.value.classicUrl ? [{ id: 'classic', label: __('Open the classic screen'), icon: 'history', href: screen.value.classicUrl }] : []),
]);

const userLinks = computed<DropdownItem[]>(() => [
	{ id: 'profile', label: __('Edit profile'), icon: 'user', href: `${session.urls.admin}profile.php` },
	{ id: 'site', label: __('Visit site'), icon: 'globe', href: session.urls.site },
	...(session.can('manage_options') ? [{ id: 'settings', label: __('Site settings'), icon: 'cog', href: `${session.urls.admin}options-general.php` }] : []),
	...(screenLinks.value.length ? [{ id: 'screen-separator', label: '', separator: true }, ...screenLinks.value] : []),
	{ id: 'separator', label: '', separator: true },
	{ id: 'logout', label: __('Log out'), icon: 'arrow-out-right-square-half', href: session.urls.login || `${session.urls.admin}../wp-login.php?action=logout` },
]);
</script>

<template>
	<header
		id="fd-toolbar"
		class="fd:flex fd:max-w-full fd:flex-row fd:items-center fd:gap-2 fd:border-b fd:border-gray-200 fd:bg-white fd:px-3 fd:py-2.5 fd:pt-[max(0.625rem,env(safe-area-inset-top))] fd:dark:border-gray-800 fd:dark:bg-gray-900 fd:sm:gap-3 fd:lg:gap-4 fd:lg:py-4 fd:xl:px-6"
	>
		<Tooltip :text="collapsed ? __('Expand sidebar') : __('Collapse sidebar')" placement="bottom" :describe="false">
			<IconButton icon="sidebar" :label="__('Toggle sidebar')" variant="outline" class="fd:max-lg:hidden" @click="emit('toggleSidebar')" />
		</Tooltip>
		<IconButton icon="menu" :label="__('Open the menu')" variant="outline" class="fd:max-sm:hidden fd:lg:hidden" @click="emit('openDrawer')" />

		<button
			v-if="searchEnabled"
			type="button"
			class="fd:flex fd:h-11 fd:min-w-11 fd:items-center fd:justify-center fd:gap-2.5 fd:rounded-lg fd:border fd:border-gray-200 fd:px-3 fd:text-theme-sm fd:text-gray-500 fd:transition-colors fd:hover:border-gray-300 fd:hover:text-gray-600 fd:dark:border-gray-800 fd:dark:text-gray-400 fd:dark:hover:border-gray-700 fd:lg:w-[26rem] fd:lg:justify-start"
			:aria-keyshortcuts="shortcut === '⌘K' ? 'Meta+K' : 'Control+K'"
			@click="emit('openSearch')"
		>
			<Icon icon="search" :size="18" class="fd:shrink-0" />
			<!-- Visible from lg up; below, the same words name the icon-only button for assistive technology. -->
			<span class="fd:sr-only fd:lg:not-sr-only fd:lg:flex-1 fd:lg:text-start">{{ __('Search…') }}</span>
			<kbd class="fd:hidden fd:shrink-0 fd:rounded-lg fd:border fd:border-gray-200 fd:bg-gray-50 fd:px-2 fd:py-1 fd:text-theme-xs fd:text-gray-500 fd:dark:border-gray-700 fd:dark:bg-gray-800 fd:dark:text-gray-400 fd:lg:block">{{ shortcut }}</kbd>
		</button>

		<!-- Clipped at every width: a long toolbar (Query Monitor's timings) spilled over the bell and the colour toggle and took their clicks. Menus open in the top layer, so the clip doesn't cut them. -->
		<div class="fd:relative fd:flex fd:min-w-0 fd:grow fd:flex-row fd:items-center fd:overflow-hidden fd:max-sm:invisible">
			<div class="fd:no-scrollbar fd:flex fd:w-full fd:flex-row fd:items-center fd:gap-4 fd:relative fd:overflow-x-auto">
				<WpToolbar />
			</div>
		</div>

		<button
			ref="bell"
			type="button"
			:aria-expanded="notificationsOpen"
			aria-haspopup="dialog"
			class="fd:relative fd:flex fd:size-11 fd:shrink-0 fd:items-center fd:justify-center fd:rounded-full fd:border fd:border-gray-200 fd:bg-white fd:text-gray-500 fd:transition-colors fd:hover:bg-gray-100 fd:hover:text-gray-700 fd:dark:border-gray-800 fd:dark:bg-gray-900 fd:dark:text-gray-400 fd:dark:hover:bg-gray-800 fd:dark:hover:text-white"
			:aria-label="bellLabel"
			data-testid="notifications-button"
			@click="emit('openNotifications')"
		>
			<Icon icon="bell" :size="20" />
			<span v-if="notificationsCount" class="fd:absolute fd:-end-0.5 fd:-top-0.5 fd:flex fd:h-4 fd:min-w-4 fd:items-center fd:justify-center fd:rounded-full fd:bg-error-500 fd:px-1 fd:text-theme-2xs fd:font-medium fd:leading-none fd:text-white" aria-hidden="true">
				{{ badge }}
			</span>
		</button>

		<Tooltip v-if="!forced" :text="isDark ? __('Light mode') : __('Dark mode')" placement="bottom" :describe="false">
			<button
				type="button"
				class="fd:flex fd:size-11 fd:shrink-0 fd:items-center fd:justify-center fd:rounded-full fd:border fd:border-gray-200 fd:bg-white fd:text-gray-500 fd:transition-colors fd:hover:bg-gray-100 fd:hover:text-gray-700 fd:dark:border-gray-800 fd:dark:bg-gray-900 fd:dark:text-gray-400 fd:dark:hover:bg-gray-800 fd:dark:hover:text-white fd:max-sm:hidden"
				:aria-label="__('Dark mode')"
				:aria-pressed="isDark"
				data-testid="color-scheme-toggle"
				@click="setColorScheme(isDark ? 'light' : 'dark')"
			>
				<Icon :icon="isDark ? 'sun' : 'moon'" :size="20" />
			</button>
		</Tooltip>

		<Dropdown :items="userLinks" :label="__('User menu')" width="16rem" sheet @select="(id) => id === 'help' && (helpOpen = true)">
			<template #trigger="{ toggle, attrs }">
				<button type="button" class="fd:flex fd:shrink-0 fd:items-center fd:gap-3 fd:rounded-full fd:text-gray-700 fd:dark:text-gray-400" v-bind="attrs" :aria-label="sprintf(__('%s, user menu'), session.user.name)" @click="toggle">
					<Avatar :src="session.user.avatar" :name="session.user.name" :size="44" />
					<span class="fd:hidden fd:max-w-32 fd:truncate fd:text-theme-sm fd:font-medium fd:xl:block">{{ session.user.name }}</span>
				</button>
			</template>
		</Dropdown>

		<ScreenHelp v-if="screen.help.tabs.length" v-model:open="helpOpen" :help="screen.help" />
	</header>
</template>
