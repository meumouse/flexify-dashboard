<script setup lang="ts">
import { computed } from 'vue';
import { useTypingFocus } from '@/composables/useTypingFocus';
import { __ } from '@/core/i18n';
import { formatUrl, isCurrentLocationMatch } from '@/shared/menu/location';
import { pickTabs } from '@/shared/menu/tabs';
import type { MenuItem } from '@/shared/menu/types';
import Icon from '@/ui/icons/Icon.vue';

/**
 * The phone's bottom tab bar: up to four destinations picked from the user's menu (`pickTabs`) and
 * "More", which opens the whole menu as a sheet.
 *
 * Fixed above the home indicator (safe-area inset), 44px+ touch targets, and out of the way while the
 * on-screen keyboard is up — it would otherwise ride up over the field being filled.
 */
const props = defineProps<{ menu: MenuItem[] }>();
const emit = defineEmits<{ more: [] }>();

const tabs = computed(() => pickTabs(props.menu));
const typing = useTypingFocus();
</script>

<template>
	<nav
		v-show="!typing"
		class="fd:fixed fd:inset-x-0 fd:bottom-0 fd:z-[9] fd:flex fd:border-t fd:border-gray-200 fd:bg-white/95 fd:pb-[env(safe-area-inset-bottom)] fd:backdrop-blur fd:dark:border-gray-800 fd:dark:bg-gray-900/95 fd:sm:hidden"
		:aria-label="__('Main sections')"
		data-fd-component="tab-bar"
	>
		<a
			v-for="tab in tabs"
			:key="tab.id"
			:href="formatUrl(tab.url)"
			:aria-current="isCurrentLocationMatch(tab.url) ? 'page' : undefined"
			:class="[
				'fd:relative fd:flex fd:min-h-14 fd:flex-1 fd:flex-col fd:items-center fd:justify-center fd:gap-0.5 fd:text-theme-2xs fd:font-medium',
				isCurrentLocationMatch(tab.url) ? 'fd:text-brand-600 fd:dark:text-brand-400' : 'fd:text-gray-500 fd:dark:text-gray-400',
			]"
		>
			<span :class="['fd:flex fd:h-7 fd:w-12 fd:items-center fd:justify-center fd:rounded-full', isCurrentLocationMatch(tab.url) ? 'fd:bg-brand-50 fd:dark:bg-brand-500/15' : '']">
				<Icon :icon="tab.icon" :size="22" />
			</span>
			<span class="fd:max-w-full fd:truncate fd:px-1">{{ tab.label }}</span>
			<span v-if="tab.notifications" class="fd:absolute fd:end-[calc(50%-1.25rem)] fd:top-1.5 fd:size-2 fd:rounded-full fd:bg-error-500" aria-hidden="true" />
		</a>
		<button
			type="button"
			class="fd:flex fd:min-h-14 fd:flex-1 fd:flex-col fd:items-center fd:justify-center fd:gap-0.5 fd:text-theme-2xs fd:font-medium fd:text-gray-500 fd:dark:text-gray-400"
			aria-haspopup="dialog"
			@click="emit('more')"
		>
			<span class="fd:flex fd:h-7 fd:w-12 fd:items-center fd:justify-center"><Icon icon="menu" :size="22" /></span>
			{{ __('More') }}
		</button>
	</nav>
</template>
