<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useToasts } from '@/composables/useToasts';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import Checkbox from '@/ui/Checkbox.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Modal from '@/ui/Modal.vue';
import Notice from '@/ui/Notice.vue';
import type { Order, OrderContextItem, OrderTax } from '@/shared/woo/types';
import { useWooApi } from '../api';
import { orderKeys, useWooMutation } from '../queries';
import { useWooStore } from '../store';
import { refundLineItems } from './orderLines';
import { totalRefunded } from './orderFormat';
import { useOrderHelpers } from './useOrderHelpers';

/** Refund an order, by item or by amount, through the gateway or by hand, with optional restock. */
const open = defineModel<boolean>('open', { default: false });

const props = withDefaults(
	defineProps<{
		order: Order;
		/** Refunded quantities and more, from the context route, keyed by item id. */
		items?: Record<number, OrderContextItem>;
		supportsGatewayRefund?: boolean;
	}>(),
	{ items: () => ({}), supportsGatewayRefund: false },
);

const emit = defineEmits<{ refunded: [] }>();

interface Line {
	id: number;
	name: string;
	max: number;
	quantity: number;
	unit: number;
	taxes: OrderTax[];
	total: number;
	originalQuantity: number;
}

const woo = useWooStore();
const { wc } = useWooApi();
const toasts = useToasts();
const { price } = useOrderHelpers();
const lines = ref<Line[]>([]);
const form = reactive({ amount: '', reason: '', restock: true, manual: false });
const error = ref('');

const createRefund = useWooMutation<{ id: number }, Record<string, unknown>>(
	(data) => wc.request<{ id: number }>('POST', `orders/${props.order.id}/refunds`, data),
	() => [orderKeys.order(props.order.id), orderKeys.context(props.order.id), orderKeys.notes(props.order.id), orderKeys.ordersRoot],
);

const available = computed(() => Math.max(0, (Number(props.order.total) || 0) - totalRefunded(props.order)));

// Built when the dialog opens: the context query refetches behind it and must not reset what was typed.
watch(open, (value) => {
	if (!value) {
		return;
	}

	error.value = '';
	Object.assign(form, { amount: '', reason: '', restock: true, manual: !props.supportsGatewayRefund });
	lines.value = (props.order.line_items ?? []).map((item) => {
		const quantity = Number(item.quantity) || 0;

		return {
			id: item.id,
			name: htmlToText(item.name),
			max: Math.max(0, quantity - (Number(props.items[item.id]?.refunded_qty) || 0)),
			quantity: 0,
			unit: quantity ? ((Number(item.total) || 0) + (Number(item.total_tax) || 0)) / quantity : 0,
			taxes: item.taxes ?? [],
			total: Number(item.total) || 0,
			originalQuantity: quantity,
		};
	});
});

/** Picking quantities fills the amount; typing an amount by hand still wins afterwards. */
function setQuantity(id: number, value: string | number): void {
	lines.value = lines.value.map((line) => (line.id === id ? { ...line, quantity: Math.min(line.max, Math.max(0, Number(value) || 0)) } : line));

	const total = lines.value.reduce((sum, line) => sum + line.quantity * line.unit, 0);

	if (total > 0) {
		form.amount = total.toFixed(woo.currency.decimals ?? 2).replace('.', woo.currency.decimal_separator || ',');
	}
}

async function submit(): Promise<void> {
	error.value = '';

	const amount = Number(woo.toDecimal(form.amount));

	if (!amount || amount <= 0) {
		error.value = __('Enter a refund amount greater than zero.');
		return;
	}

	if (amount > available.value + 0.001) {
		error.value = sprintf(__('The refund amount cannot exceed %s.'), price(available.value, props.order));
		return;
	}

	await createRefund.mutateAsync({
		amount: woo.toDecimal(form.amount),
		reason: form.reason,
		api_refund: !form.manual,
		api_restock: form.restock,
		line_items: refundLineItems(lines.value),
	});

	toasts.success(__('Refund created'));
	open.value = false;
	emit('refunded');
}
</script>

<template>
	<Modal v-model:open="open" size="lg" :title="__('Refund order')" :description="sprintf(__('Available to refund: %s'), price(available, order))" persistent>
		<div class="fd:flex fd:flex-col fd:gap-5">
			<Notice v-if="error" tone="error" :title="error" />
			<ul v-if="lines.length" class="fd:divide-y fd:divide-ui-border fd:rounded-xl fd:border fd:border-ui-border" :aria-label="__('Items to refund')">
				<li v-for="line in lines" :key="line.id" class="fd:flex fd:flex-wrap fd:items-center fd:gap-3 fd:px-3 fd:py-3">
					<div class="fd:min-w-0 fd:flex-1">
						<p class="fd:text-theme-sm fd:text-ui-text">{{ line.name }}</p>
						<p class="fd:text-theme-xs fd:text-ui-muted">{{ price(line.unit, order) }} · {{ sprintf(__('%d available'), line.max) }}</p>
					</div>
					<div class="fd:w-24">
						<Input
							:model-value="String(line.quantity)"
							type="number"
							min="0"
							:max="line.max"
							step="1"
							:disabled="!line.max"
							:aria-label="sprintf(__('Quantity of %s to refund'), line.name)"
							@update:model-value="setQuantity(line.id, $event)"
						/>
					</div>
				</li>
			</ul>
			<div class="fd:grid fd:gap-4 fd:sm:grid-cols-2">
				<FormField :label="sprintf(__('Refund amount (%s)'), woo.currency.symbol)" required><Input v-model="form.amount" inputmode="decimal" /></FormField>
				<FormField :label="__('Reason (optional)')"><Input v-model="form.reason" /></FormField>
			</div>
			<div class="fd:flex fd:flex-col fd:gap-3">
				<Checkbox v-model="form.restock" :label="__('Restock refunded items')" />
				<Checkbox v-if="supportsGatewayRefund" v-model="form.manual" :label="__('Refund manually')" :description="__('Record the refund without sending it to the payment gateway.')" />
				<Notice v-else :title="__('Manual refund')">{{ __('The payment method does not support automatic refunds. Remember to return the money to the customer manually.') }}</Notice>
			</div>
		</div>
		<template #footer>
			<Button variant="outline" @click="open = false">{{ __('Cancel') }}</Button>
			<Button variant="danger" :loading="createRefund.isLoading.value" @click="submit">
				{{ form.amount ? sprintf(__('Refund %s'), price(woo.toDecimal(form.amount), order)) : __('Refund') }}
			</Button>
		</template>
	</Modal>
</template>
