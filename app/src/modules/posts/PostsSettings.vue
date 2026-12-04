<script setup lang="ts">
import { computed } from 'vue';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import Checkbox from '@/ui/Checkbox.vue';
import DatePicker from '@/ui/DatePicker.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Popover from '@/ui/Popover.vue';
import Select from '@/ui/Select.vue';
import Switch from '@/ui/Switch.vue';
import ChoiceList from './ChoiceList.vue';
import { columnLabel } from './postsData';
import { useTerms } from './queries';
import type { PostColumn, PostsFilters } from './types';

/**
 * The settings panel of the list: what it shows (category, date), how much of it, in what order, and
 * which columns. On a phone it opens as a sheet.
 */
const props = defineProps<{
	filters: PostsFilters;
	columns: PostColumn[];
	expandAll: boolean;
	hierarchical: boolean;
	supportsCategories: boolean;
}>();

const emit = defineEmits<{
	change: [patch: Partial<PostsFilters>];
	toggleColumn: [key: string];
	moveColumn: [key: string, direction: -1 | 1];
	expandAll: [value: boolean];
}>();

const categories = useTerms('categories', () => props.supportsCategories);

const chosenCategories = computed({
	get: () => props.filters.categories.split(',').filter(Boolean).map(Number),
	set: (ids: number[]) => emit('change', { categories: ids.join(',') }),
});

const field = <K extends keyof PostsFilters>(key: K) =>
	computed({
		get: () => props.filters[key],
		set: (value: PostsFilters[K]) => emit('change', { [key]: value }),
	});

const startDate = field('start_date');
const endDate = field('end_date');
const orderby = field('orderby');
const order = field('order');
const perPage = computed({
	get: () => props.filters.per_page,
	set: (value: string | number) => emit('change', { per_page: Math.min(100, Math.max(1, Number(value) || 1)) }),
});
const expand = computed({ get: () => props.expandAll, set: (value: boolean) => emit('expandAll', value) });

const orderByOptions = computed(() => props.columns.filter((column) => column.sort_key).map((column) => ({ value: String(column.sort_key), label: columnLabel(column) })));
const orderOptions = [
	{ value: 'ASC', label: __('Ascending') },
	{ value: 'DESC', label: __('Descending') },
];
</script>

<template>
	<Popover :label="__('List settings')" width="24rem" sheet>
		<template #trigger="{ toggle, attrs }">
			<Button variant="outline" icon="cog" class="max-sm:min-h-11" v-bind="attrs" @click="toggle">{{ __('Settings') }}</Button>
		</template>

		<div class="flex max-h-[min(36rem,80dvh)] flex-col gap-6 overflow-y-auto p-4">
			<section class="flex flex-col gap-3">
				<h2 class="text-theme-sm font-semibold text-ui-text">{{ __('Filters') }}</h2>
				<FormField v-if="supportsCategories" group :label="__('Categories')">
					<ChoiceList v-model="chosenCategories" :options="categories.data.value ?? []" :loading="categories.isPending.value" />
				</FormField>
				<div class="grid grid-cols-2 gap-3">
					<FormField :label="__('From')"><DatePicker v-model="startDate" size="sm" :max="endDate || undefined" /></FormField>
					<FormField :label="__('To')"><DatePicker v-model="endDate" size="sm" :min="startDate || undefined" /></FormField>
				</div>
			</section>

			<section class="flex flex-col gap-3">
				<h2 class="text-theme-sm font-semibold text-ui-text">{{ __('Table settings') }}</h2>
				<FormField :label="__('Per page')"><Input v-model="perPage" type="number" size="sm" :min="1" :max="100" /></FormField>
				<FormField v-if="orderByOptions.length" :label="__('Order by')"><Select v-model="orderby" :options="orderByOptions" size="sm" /></FormField>
				<FormField :label="__('Order')"><Select v-model="order" :options="orderOptions" size="sm" /></FormField>
				<FormField v-if="hierarchical" inline :label="__('Show child items')"><Switch v-model="expand" /></FormField>
			</section>

			<section class="flex flex-col gap-2">
				<h2 class="text-theme-sm font-semibold text-ui-text">{{ __('Columns') }}</h2>
				<ul class="flex flex-col gap-1">
					<li v-for="(column, index) in columns" :key="column.key" class="flex items-center gap-1">
						<Checkbox :model-value="column.active" :label="columnLabel(column)" class="min-w-0 flex-1 py-1 max-sm:min-h-11 max-sm:items-center" @update:model-value="emit('toggleColumn', column.key)" />
						<IconButton icon="chevron-up" :label="sprintf(__('Move %s up'), columnLabel(column))" size="sm" :tooltip="false" :disabled="index === 0" @click="emit('moveColumn', column.key, -1)" />
						<IconButton icon="chevron-down" :label="sprintf(__('Move %s down'), columnLabel(column))" size="sm" :tooltip="false" :disabled="index === columns.length - 1" @click="emit('moveColumn', column.key, 1)" />
					</li>
				</ul>
			</section>
		</div>
	</Popover>
</template>
