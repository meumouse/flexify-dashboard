<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { __, _n, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Modal from '@/ui/Modal.vue';
import Segmented from '@/ui/Segmented.vue';
import type { BulkPriceValue } from '@/shared/woo/types';
import { useWooStore } from '../store';

/**
 * Raise, lower or set the regular or sale price of the selected products, by a percentage or an
 * amount. Variations of variable products follow (the bulk route handles them).
 */
const open = defineModel<boolean>('open', { default: false });

defineProps<{ count: number }>();

const emit = defineEmits<{ apply: [value: BulkPriceValue] }>();

const woo = useWooStore();

// Segmented speaks strings; the union is restored when the value leaves the form.
const target = ref<string>('regular');
const operation = ref<string>('increase');
const mode = ref<string>('percent');
const amount = ref('');

watch(open, (value) => {
	if (value) {
		target.value = 'regular';
		operation.value = 'increase';
		mode.value = 'percent';
		amount.value = '';
	}
});

const valid = computed(() => amount.value !== '' && Number(woo.toDecimal(amount.value)) >= 0);
const amountLabel = computed(() =>
	operation.value !== 'set' && mode.value === 'percent' ? sprintf(__('Amount (%s)'), '%') : sprintf(__('Amount (%s)'), woo.currency.symbol),
);

function apply(): void {
	if (!valid.value) {
		return;
	}

	emit('apply', {
		target: target.value as BulkPriceValue['target'],
		operation: operation.value as BulkPriceValue['operation'],
		mode: (operation.value === 'set' ? 'fixed' : mode.value) as BulkPriceValue['mode'],
		amount: woo.toDecimal(amount.value),
	});
	open.value = false;
}
</script>

<template>
	<Modal
		v-model:open="open"
		size="sm"
		:title="__('Adjust prices')"
		:description="sprintf(_n('%d selected product. Variations of variable products are updated too.', '%d selected products. Variations of variable products are updated too.', count), count)"
	>
		<form id="fd-bulk-price" class="fd:flex fd:flex-col fd:gap-5" @submit.prevent="apply">
			<FormField :label="__('Price')" group>
				<Segmented
					v-model="target"
					:label="__('Price')"
					:options="[
						{ value: 'regular', label: __('Regular price') },
						{ value: 'sale', label: __('Sale price') },
					]"
				/>
			</FormField>
			<FormField :label="__('Operation')" group>
				<Segmented
					v-model="operation"
					:label="__('Operation')"
					:options="[
						{ value: 'increase', label: __('Increase') },
						{ value: 'decrease', label: __('Decrease') },
						{ value: 'set', label: __('Set to') },
					]"
				/>
			</FormField>
			<FormField v-if="operation !== 'set'" :label="__('Adjust by')" group>
				<Segmented
					v-model="mode"
					:label="__('Adjust by')"
					:options="[
						{ value: 'percent', label: __('Percentage') },
						{ value: 'fixed', label: __('Fixed amount') },
					]"
				/>
			</FormField>
			<FormField :label="amountLabel" required>
				<Input v-model="amount" inputmode="decimal" autofocus />
			</FormField>
		</form>
		<template #footer>
			<Button variant="outline" @click="open = false">{{ __('Cancel') }}</Button>
			<Button type="submit" form="fd-bulk-price" :disabled="!valid">{{ __('Apply') }}</Button>
		</template>
	</Modal>
</template>
