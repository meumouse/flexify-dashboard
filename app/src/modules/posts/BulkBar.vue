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
	<div role="toolbar" :aria-label="__('Bulk actions')" class="flex flex-wrap items-center gap-2 rounded-xl bg-ui-surface-muted px-3 py-2" data-fd-component="bulk-bar">
		<span class="me-auto text-theme-sm font-medium text-ui-text" aria-live="polite">{{ sprintf(__('%s selected'), String(count)) }}</span>
		<slot />
		<IconButton icon="x" :label="__('Clear selection')" size="sm" @click="$emit('clear')" />
	</div>
</template>
