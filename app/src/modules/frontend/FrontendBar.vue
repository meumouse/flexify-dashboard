<script setup lang="ts">
import { computed } from 'vue';
import { __, sprintf } from '@/core/i18n';
import { useColorScheme } from '@/shell/useColorScheme';
import { useSessionStore } from '@/stores/session';
import Avatar from '@/ui/Avatar.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import IconButton from '@/ui/IconButton.vue';
import Icon from '@/ui/icons/Icon.vue';

/**
 * The plugin's bar on the site itself, in place of the WordPress toolbar: a way back into the admin,
 * the colour scheme and the user menu. There is no sidebar to collapse and no notices to count.
 *
 * It sits where WordPress keeps room for its toolbar (32px, 46px on phones) and, like that toolbar,
 * scrolls away on narrow phones. The `.dark` class goes on the bar only: the theme decides how the
 * rest of the page looks. Tooltips are off because they render into a portal outside the bar's
 * shadow root, where its styles do not reach.
 */
const session = useSessionStore();
const { isDark, forced, setColorScheme } = useColorScheme();
const logo = computed(() => String((session.settings as { logo?: string }).logo ?? ''));

const userLinks = computed<DropdownItem[]>(() => [
	{ id: 'dashboard', label: __('Dashboard'), icon: 'home', href: session.urls.admin },
	{ id: 'profile', label: __('Edit my profile'), icon: 'user', href: `${session.urls.admin}profile.php` },
	{ id: 'separator', label: '', separator: true },
	{ id: 'logout', label: __('Log out'), icon: 'arrow-out-right-square-half', href: `${session.urls.login}?action=logout` },
]);
</script>

<template>
	<div :class="['font-sans', isDark ? 'dark' : '']">
		<nav
			class="fixed inset-x-0 top-0 z-[99999] flex h-[var(--wp-admin--admin-bar--height,32px)] items-center gap-2 border-b border-gray-200 bg-white px-3 text-ui-text dark:border-gray-800 dark:bg-gray-900 max-[600px]:absolute sm:px-4"
			:aria-label="__('Site toolbar')"
			data-fd-component="frontend-bar"
		>
			<a
				:href="session.urls.admin"
				class="flex h-full items-center gap-2 rounded-lg px-1 text-gray-500 focus-visible:outline-2 focus-visible:outline-ui-primary dark:text-gray-400"
				:aria-label="__('Go to the dashboard')"
			>
				<img v-if="logo" :src="logo" alt="" aria-hidden="true" class="h-5 max-w-32 object-contain" />
				<Icon v-else icon="home" :size="20" />
			</a>

			<span class="flex-1" />

			<IconButton
				v-if="!forced"
				:icon="isDark ? 'sun' : 'moon'"
				:label="isDark ? __('Use the light theme') : __('Use the dark theme')"
				size="sm"
				:tooltip="false"
				@click="setColorScheme(isDark ? 'light' : 'dark')"
			/>

			<Dropdown :items="userLinks" :label="__('Your account')" width="14rem">
				<template #trigger="{ toggle, attrs }">
					<button
						type="button"
						class="flex shrink-0 items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-primary"
						v-bind="attrs"
						:aria-label="sprintf(__('%s, your account'), session.user.name || session.user.email)"
						@click="toggle"
					>
						<Avatar :src="session.user.avatar" :name="session.user.name || session.user.email" :size="26" />
					</button>
				</template>
			</Dropdown>
		</nav>
	</div>
</template>
