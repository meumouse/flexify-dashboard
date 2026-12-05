<script setup lang="ts">
import { __ } from '@/core/i18n';
import Skeleton from '@/ui/Skeleton.vue';
import Icon from '@/ui/icons/Icon.vue';

/**
 * The three states a card shows before its content: loading (skeleton rows the height of what is
 * coming, so nothing jumps when it arrives), failed, and empty.
 */
withDefaults(
	defineProps<{
		state: 'loading' | 'error' | 'empty';
		/** Rows of the loading skeleton. */
		rows?: number;
		icon?: string;
		message?: string;
	}>(),
	{ rows: 3, icon: 'package', message: '' },
);
</script>

<template>
	<div v-if="state === 'loading'" class="fd:grid fd:gap-3" role="status" aria-busy="true">
		<span class="fd:sr-only">{{ __('Loading') }}</span>
		<Skeleton v-for="row in rows" :key="row" height="2.5rem" rounded="control" />
	</div>
	<div v-else class="fd:py-8 fd:text-center" :role="state === 'error' ? 'alert' : undefined">
		<Icon :icon="state === 'error' ? 'alert-circle' : icon" :size="32" class="fd:mx-auto fd:mb-3 fd:text-gray-300 fd:dark:text-gray-600" />
		<p class="fd:text-theme-sm fd:text-gray-500 fd:dark:text-gray-400">{{ message || (state === 'error' ? __('Could not load this card.') : '') }}</p>
	</div>
</template>
