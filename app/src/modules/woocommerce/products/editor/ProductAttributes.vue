<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import Checkbox from '@/ui/Checkbox.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Icon from '@/ui/icons/Icon.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Select from '@/ui/Select.vue';
import type { AttributeTerm, ProductAttributeValue } from '@/shared/woo/types';
import { fetchAll, useWooApi } from '../../api';
import { useAttributes } from '../../queries';

/**
 * The attributes of a product, in the `wc/v3` shape. A global attribute picks its values from the
 * terms of its taxonomy (new ones can be created here); a custom one takes a free list typed by the
 * user.
 */
const attributes = defineModel<ProductAttributeValue[]>({ default: () => [] });

const props = withDefaults(defineProps<{ isVariable?: boolean }>(), { isVariable: false });

const { wc } = useWooApi();
const toasts = useToasts();
const globalQuery = useAttributes();
const terms = reactive<Record<number, AttributeTerm[]>>({});
const newTerm = reactive<Record<number, string>>({});
const customValues = reactive<Record<number, string>>({});
const toAdd = ref('');

const splitValues = (value: string): string[] =>
	String(value || '')
		.split(/[|,]/)
		.map((item) => item.trim())
		.filter(Boolean);

async function loadTerms(attributeId: number): Promise<void> {
	if (attributeId && !terms[attributeId]) {
		terms[attributeId] = [];
		terms[attributeId] = await fetchAll<AttributeTerm>(wc, `products/attributes/${attributeId}/terms`, { _fields: 'id,name,slug' }).catch(() => []);
	}
}

// The values of every global attribute already on the product.
watch(
	() => attributes.value.map((attribute) => attribute.id).join(','),
	() => attributes.value.filter((attribute) => attribute.id).forEach((attribute) => void loadTerms(attribute.id)),
	{ immediate: true },
);

const availableOptions = computed(() => [
	...(globalQuery.data.value ?? []).filter((attribute) => !attributes.value.some((item) => item.id === attribute.id)).map((attribute) => ({ value: String(attribute.id), label: attribute.name })),
	{ value: 'custom', label: __('Custom attribute') },
]);

function update(index: number, patch: Partial<ProductAttributeValue>): void {
	attributes.value = attributes.value.map((attribute, itemIndex) => (itemIndex === index ? { ...attribute, ...patch } : attribute));
}

function addAttribute(): void {
	const position = attributes.value.length;

	if (toAdd.value === 'custom') {
		attributes.value = [...attributes.value, { id: 0, name: '', position, visible: true, variation: props.isVariable, options: [] }];
	} else {
		const global = (globalQuery.data.value ?? []).find((attribute) => String(attribute.id) === toAdd.value);

		if (global) {
			attributes.value = [...attributes.value, { id: global.id, name: global.name, position, visible: true, variation: props.isVariable, options: [] }];
		}
	}

	toAdd.value = '';
}

function removeAttribute(index: number): void {
	attributes.value = attributes.value.filter((_, itemIndex) => itemIndex !== index).map((attribute, position) => ({ ...attribute, position }));
}

function toggleTerm(index: number, name: string): void {
	const options = attributes.value[index].options ?? [];

	update(index, { options: options.includes(name) ? options.filter((option) => option !== name) : [...options, name] });
}

async function createTerm(index: number, attributeId: number): Promise<void> {
	const name = String(newTerm[attributeId] || '').trim();

	if (!name) {
		return;
	}

	try {
		const created = await wc.request<AttributeTerm>('POST', `products/attributes/${attributeId}/terms`, { name });

		terms[attributeId] = [...(terms[attributeId] ?? []), created];
		newTerm[attributeId] = '';
		toggleTerm(index, created.name);
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}

function commitCustomValues(index: number): void {
	const values = splitValues(customValues[index] ?? '');

	if (values.length) {
		update(index, { options: [...new Set([...(attributes.value[index].options ?? []), ...values])] });
		customValues[index] = '';
	}
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-4">
		<EmptyState
			v-if="!attributes.length"
			icon="layers"
			:title="__('No attributes yet')"
			:description="isVariable ? __('Add attributes such as size or color to create variations.') : __('Attributes show extra information such as material or size.')"
		/>

		<div v-for="(attribute, index) in attributes" :key="`${attribute.id}-${index}`" class="fd:rounded-xl fd:border fd:border-ui-border fd:p-4">
			<div class="fd:flex fd:items-start fd:gap-3">
				<div class="fd:min-w-0 fd:flex-1">
					<p v-if="attribute.id" class="fd:flex fd:items-center fd:gap-2 fd:font-medium fd:text-ui-text">
						{{ attribute.name }}
						<span class="fd:rounded-full fd:bg-ui-surface-muted fd:px-2 fd:py-0.5 fd:text-theme-xs fd:font-normal fd:text-ui-muted">{{ __('Global') }}</span>
					</p>
					<Input v-else :model-value="attribute.name" size="sm" :placeholder="__('Attribute name, e.g. Material')" :aria-label="__('Attribute name')" @update:model-value="update(index, { name: String($event) })" />
				</div>
				<IconButton icon="trash" :label="sprintf(__('Remove attribute %s'), attribute.name || String(index + 1))" @click="removeAttribute(index)" />
			</div>

			<div v-if="attribute.id" class="fd:mt-3">
				<div class="fd:flex fd:flex-wrap fd:gap-2" role="group" :aria-label="sprintf(__('Values of %s'), attribute.name)">
					<button
						v-for="term in terms[attribute.id] ?? []"
						:key="term.id"
						type="button"
						:aria-pressed="attribute.options.includes(term.name)"
						:class="[
							'fd:min-h-9 fd:rounded-full fd:border fd:px-3 fd:py-1 fd:text-theme-sm fd:transition-colors fd:focus-visible:outline-2 fd:focus-visible:outline-offset-2 fd:focus-visible:outline-ui-primary',
							attribute.options.includes(term.name) ? 'fd:border-ui-primary fd:bg-ui-primary/10 fd:text-ui-primary' : 'fd:border-ui-border fd:text-ui-muted fd:hover:text-ui-text',
						]"
						@click="toggleTerm(index, term.name)"
					>
						{{ term.name }}
					</button>
					<span v-if="!(terms[attribute.id] ?? []).length" class="fd:text-theme-sm fd:text-ui-muted">{{ __('This attribute has no values yet.') }}</span>
				</div>
				<div class="fd:mt-3 fd:flex fd:flex-wrap fd:items-center fd:gap-2">
					<div class="fd:w-full fd:@lg:w-48">
						<Input v-model="newTerm[attribute.id]" size="sm" :placeholder="__('New value')" :aria-label="sprintf(__('New value of %s'), attribute.name)" @keydown.enter.prevent="createTerm(index, attribute.id)" />
					</div>
					<Button size="sm" variant="outline" icon="plus" @click="createTerm(index, attribute.id)">{{ __('Add value') }}</Button>
					<Button v-if="(terms[attribute.id] ?? []).length" size="sm" variant="ghost" @click="update(index, { options: (terms[attribute.id] ?? []).map((term) => term.name) })">
						{{ __('Select all') }}
					</Button>
				</div>
			</div>

			<div v-else class="fd:mt-3">
				<ul v-if="attribute.options.length" class="fd:mb-3 fd:flex fd:flex-wrap fd:gap-2">
					<li v-for="option in attribute.options" :key="option" class="fd:inline-flex fd:items-center fd:gap-1 fd:rounded-full fd:bg-ui-surface-muted fd:py-1 fd:ps-3 fd:pe-1 fd:text-theme-sm fd:text-ui-text">
						{{ option }}
						<button
							type="button"
							class="fd:inline-flex fd:size-8 fd:items-center fd:justify-center fd:rounded-full fd:text-ui-muted fd:hover:text-ui-danger"
							:aria-label="sprintf(__('Remove %s'), option)"
							@click="update(index, { options: attribute.options.filter((item) => item !== option) })"
						>
							<Icon icon="x" :size="16" />
						</button>
					</li>
				</ul>
				<Input
					v-model="customValues[index]"
					size="sm"
					:placeholder="__('Type values separated by commas and press Enter')"
					:aria-label="__('Attribute values')"
					@keydown.enter.prevent="commitCustomValues(index)"
					@focusout="commitCustomValues(index)"
				/>
			</div>

			<div class="fd:mt-4 fd:flex fd:flex-wrap fd:gap-x-6 fd:gap-y-2">
				<Checkbox :model-value="attribute.visible" :label="__('Visible on the product page')" @update:model-value="update(index, { visible: $event })" />
				<Checkbox v-if="isVariable" :model-value="attribute.variation" :label="__('Used for variations')" @update:model-value="update(index, { variation: $event })" />
			</div>
		</div>

		<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-2">
			<div class="fd:w-full fd:@lg:w-60"><Select v-model="toAdd" :options="availableOptions" :placeholder="__('Add attribute…')" :aria-label="__('Attribute to add')" /></div>
			<Button variant="outline" icon="plus" :disabled="!toAdd" @click="addAttribute">{{ __('Add') }}</Button>
		</div>
	</div>
</template>
