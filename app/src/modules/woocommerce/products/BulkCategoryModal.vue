<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { __, _n, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import Modal from '@/ui/Modal.vue';
import Select from '@/ui/Select.vue';
import type { Option } from '@/shared/woo/types';

/** Add a category to the selected products, or take one off them. */
const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{ mode: 'add' | 'remove'; options: Option[]; count: number }>();

const emit = defineEmits<{ apply: [categoryId: number] }>();

const category = ref('');

watch(open, (value) => {
	if (value) {
		category.value = '';
	}
});

const title = computed(() => (props.mode === 'add' ? __('Add category') : __('Remove category')));

function apply(): void {
	if (!category.value) {
		return;
	}

	emit('apply', Number(category.value));
	open.value = false;
}
</script>

<template>
	<Modal v-model:open="open" size="sm" :title="title" :description="sprintf(_n('%d selected product.', '%d selected products.', count), count)">
		<FormField :label="__('Category')">
			<Select v-model="category" :options="options" :placeholder="__('Select a category')" />
		</FormField>
		<template #footer>
			<Button variant="outline" @click="open = false">{{ __('Cancel') }}</Button>
			<Button :variant="mode === 'add' ? 'primary' : 'danger'" :disabled="!category" @click="apply">{{ title }}</Button>
		</template>
	</Modal>
</template>
