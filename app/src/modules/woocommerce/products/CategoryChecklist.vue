<script setup lang="ts">
import { computed, ref } from 'vue';
import { __ } from '@/core/i18n';
import Checkbox from '@/ui/Checkbox.vue';
import Input from '@/ui/Input.vue';
import type { Category } from '@/shared/woo/types';
import { categoryTree } from './productFormat';

/**
 * The categories of a product, as the tree with a box each. A filter shows up when the list is long;
 * while filtering, matches are listed flat (their parents may not match).
 */
const model = defineModel<number[]>({ default: () => [] });

const props = defineProps<{ categories: Category[]; label: string }>();

const search = ref('');

const tree = computed(() => {
	const all = categoryTree(props.categories);
	const term = search.value.trim().toLowerCase();

	return term ? all.filter((category) => category.label.toLowerCase().includes(term)).map((category) => ({ ...category, depth: 0 })) : all;
});

function toggle(id: number, on: boolean): void {
	model.value = on ? [...new Set([...model.value, id])] : model.value.filter((item) => item !== id);
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-3" role="group" :aria-label="label">
		<Input v-if="categories.length > 8" v-model="search" type="search" icon="search" size="sm" :aria-label="__('Filter categories')" :placeholder="__('Filter categories')" />
		<div class="fd:flex fd:max-h-64 fd:flex-col fd:gap-2 fd:relative fd:overflow-y-auto fd:pe-1">
			<div v-for="category in tree" :key="category.id" :style="{ paddingInlineStart: `${category.depth * 1.25}rem` }">
				<Checkbox :model-value="model.includes(category.id)" :label="category.label" @update:model-value="toggle(category.id, $event)" />
			</div>
			<p v-if="!tree.length" class="fd:text-theme-sm fd:text-ui-muted">{{ __('No categories found.') }}</p>
		</div>
	</div>
</template>
