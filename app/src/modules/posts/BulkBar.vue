<script setup lang="ts">
import { __, sprintf } from '@/core/i18n';
import IconButton from '@/ui/IconButton.vue';

/**
 * The actions for the rows picked in a list, with how many there are and a way to drop the choice.
 * It sits above the list instead of floating over it, so on a phone it never covers the bottom bar.
 */
defineProps<{
	/** How many rows are picked. */
	count: number;
}>();

defineEmits<{ clear: [] }>();
</script>

<template>
	<div role="toolbar" :aria-label="__('Bulk actions')" class="fd:flex fd:flex-wrap fd:items-center fd:gap-2 fd:rounded-xl fd:bg-ui-surface-muted fd:px-3 fd:py-2" data-fd-component="bulk-bar">
		<span class="fd:me-auto fd:text-theme-sm fd:font-medium fd:text-ui-text" aria-live="polite">{{ sprintf(__('%s selected'), String(count)) }}</span>
		<slot />
		<IconButton icon="x" :label="__('Clear selection')" size="sm" @click="$emit('clear')" />
	</div>
</template>
