<script setup lang="ts">
import { __ } from '@/core/i18n';
import Button from '@/ui/Button.vue';

/** A filter in effect, said in words, with the way to drop it. */
export interface FilterChip {
	key: string;
	label: string;
	remove: () => void;
}

/**
 * The filters a list is narrowed by, each one removable, so nobody wonders why a list is short.
 * Draws nothing when no filter is on.
 */
defineProps<{ chips: FilterChip[] }>();

defineEmits<{ clear: [] }>();
</script>

<template>
	<div v-if="chips.length" class="fd:flex fd:flex-wrap fd:items-center fd:gap-2">
		<Button
			v-for="chip in chips"
			:key="chip.key"
			variant="secondary"
			size="sm"
			icon-end="x"
			:aria-label="`${chip.label}. ${__('Remove this filter')}`"
			class="fd:max-sm:h-11"
			@click="chip.remove()"
		>
			{{ chip.label }}
		</Button>
		<Button v-if="chips.length > 1" variant="ghost" size="sm" class="fd:max-sm:h-11" @click="$emit('clear')">{{ __('Clear filters') }}</Button>
	</div>
</template>
