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
		class="fixed inset-x-0 bottom-0 z-[9] flex border-t border-gray-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-gray-800 dark:bg-gray-900/95 sm:hidden"
		:aria-label="__('Main sections')"
		data-fd-component="tab-bar"
	>
		<a
			v-for="tab in tabs"
			:key="tab.id"
			:href="formatUrl(tab.url)"
			:aria-current="isCurrentLocationMatch(tab.url) ? 'page' : undefined"
			:class="[
				'relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-theme-2xs font-medium',
				isCurrentLocationMatch(tab.url) ? 'text-brand-600 dark:text-brand-400' : 'text-gray-500 dark:text-gray-400',
			]"
		>
			<span :class="['flex h-7 w-12 items-center justify-center rounded-full', isCurrentLocationMatch(tab.url) ? 'bg-brand-50 dark:bg-brand-500/15' : '']">
				<Icon :icon="tab.icon" :size="22" />
			</span>
			<span class="max-w-full truncate px-1">{{ tab.label }}</span>
			<span v-if="tab.notifications" class="absolute end-[calc(50%-1.25rem)] top-1.5 size-2 rounded-full bg-error-500" aria-hidden="true" />
		</a>
		<button
			type="button"
			class="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-theme-2xs font-medium text-gray-500 dark:text-gray-400"
			aria-haspopup="dialog"
			@click="emit('more')"
		>
			<span class="flex h-7 w-12 items-center justify-center"><Icon icon="menu" :size="22" /></span>
			{{ __('More') }}
		</button>
	</nav>
</template>
