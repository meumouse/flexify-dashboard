<script setup lang="ts">
import { computed, ref } from 'vue';
import { __ } from '@/core/i18n';
import Checkbox from '@/ui/Checkbox.vue';
import Input from '@/ui/Input.vue';
import Skeleton from '@/ui/Skeleton.vue';

/**
 * Several choices out of a list (categories, tags): a box per choice, with a filter once the list is
 * long. Put it inside a `FormField group`, which names the group.
 */
const model = defineModel<number[]>({ default: () => [] });

const props = withDefaults(
	defineProps<{
		options: { value: string; label: string }[];
		loading?: boolean;
		/** Text when there is nothing to choose. */
		empty?: string;
	}>(),
	{ loading: false, empty: '' },
);

const filter = ref('');
const shown = computed(() => {
	const needle = filter.value.trim().toLowerCase();

	return needle ? props.options.filter((option) => option.label.toLowerCase().includes(needle)) : props.options;
});

function set(value: string, on: boolean): void {
	const id = Number(value);
	const rest = model.value.filter((entry) => entry !== id);

	model.value = on ? [...rest, id] : rest;
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-2" data-fd-component="choice-list">
		<Input v-if="options.length > 8" v-model="filter" type="search" icon="search" size="sm" :placeholder="__('Filter')" :aria-label="__('Filter')" />
		<Skeleton v-if="loading" :lines="3" />
		<p v-else-if="!options.length" class="fd:text-theme-sm fd:text-ui-muted">{{ empty || __('Nothing to choose.') }}</p>
		<div v-else class="fd:flex fd:max-h-48 fd:flex-col fd:gap-2 fd:relative fd:overflow-y-auto fd:overscroll-contain fd:rounded-lg fd:border fd:border-ui-border fd:p-3">
			<Checkbox
				v-for="option in shown"
				:key="option.value"
				:model-value="model.includes(Number(option.value))"
				:label="option.label"
				class="fd:max-sm:min-h-11 fd:max-sm:items-center"
				@update:model-value="(on: boolean) => set(option.value, on)"
			/>
		</div>
	</div>
</template>
