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
	<div :class="['fd:font-sans', isDark ? 'dark' : '']">
		<nav
			class="fd:fixed fd:inset-x-0 fd:top-0 fd:z-[99999] fd:flex fd:h-[var(--wp-admin--admin-bar--height,32px)] fd:items-center fd:gap-2 fd:border-b fd:border-gray-200 fd:bg-white fd:px-3 fd:text-ui-text fd:dark:border-gray-800 fd:dark:bg-gray-900 fd:max-[600px]:absolute fd:sm:px-4"
			:aria-label="__('Site toolbar')"
			data-fd-component="frontend-bar"
		>
			<a
				:href="session.urls.admin"
				class="fd:flex fd:h-full fd:items-center fd:gap-2 fd:rounded-lg fd:px-1 fd:text-gray-500 fd:focus-visible:outline-2 fd:focus-visible:outline-ui-primary fd:dark:text-gray-400"
				:aria-label="__('Go to the dashboard')"
			>
				<img v-if="logo" :src="logo" alt="" aria-hidden="true" class="fd:h-5 fd:max-w-32 fd:object-contain" />
				<Icon v-else icon="home" :size="20" />
			</a>

			<span class="fd:flex-1" />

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
						class="fd:flex fd:shrink-0 fd:items-center fd:rounded-full fd:focus-visible:outline-2 fd:focus-visible:outline-offset-2 fd:focus-visible:outline-ui-primary"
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
