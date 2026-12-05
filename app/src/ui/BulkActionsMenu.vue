<script setup lang="ts">
import { __ } from '@/core/i18n';
import Button from './Button.vue';
import Dropdown from './Dropdown.vue';

/**
 * The bulk actions a list did not write itself: the ones other plugins registered for it. Draws
 * nothing when there are none, so a list can always have it among its bulk actions.
 */
defineProps<{
	/** The actions: `id` is what `select` answers with. */
	actions: { id: string; label: string }[];
	/** Whether one of them is running. */
	loading?: boolean;
}>();

defineEmits<{
	/** An action was picked. */
	select: [id: string];
}>();
</script>

<template>
	<Dropdown v-if="actions.length" :items="actions" :label="__('More actions')" align="left" sheet data-fd-component="bulk-actions-menu" @select="$emit('select', $event)">
		<template #trigger="{ toggle, attrs }">
			<Button size="sm" variant="outline" icon-end="chevron-down" class="fd:max-sm:min-h-11" :loading="loading" v-bind="attrs" @click="toggle">{{ __('More actions') }}</Button>
		</template>
	</Dropdown>
</template>
