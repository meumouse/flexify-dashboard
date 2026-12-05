<script setup lang="ts">
import { ref, watch } from 'vue';
import { useExtensionFields } from '@/composables/useExtensionFields';
import { useToasts } from '@/composables/useToasts';
import { __ } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import ExtensionFields from '@/ui/ExtensionFields.vue';
import Modal from '@/ui/Modal.vue';
import type { Address, Order } from '@/shared/woo/types';
import { useUpdateOrder } from '../queries';
import AddressFields from './AddressFields.vue';
import { ADDRESS_FIELDS, emptyAddress } from './orderFormat';

/** Edit the billing or the shipping address of an order. */
const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{ order: Order; type: 'billing' | 'shipping' }>();

const emit = defineEmits<{ saved: [order: Order] }>();

const toasts = useToasts();
const updateOrder = useUpdateOrder();
const address = ref<Address>(emptyAddress());
// The fields extensions add to this address on WooCommerce's order screen (`woocommerce_admin_billing_fields`
// and `woocommerce_admin_shipping_fields`): a tax number, a house number, a neighbourhood.
const extra = useExtensionFields(() => (open.value ? { scope: props.type === 'billing' ? 'order-billing' : 'order-shipping', id: props.order.id } : null));

watch(
	() => [open.value, props.type],
	() => {
		if (open.value) {
			address.value = { ...emptyAddress(), ...(props.order?.[props.type] ?? {}) };
			extra.reset();
		}
	},
	{ immediate: true },
);

function copyFromBilling(): void {
	const { email: _email, ...billing } = props.order.billing ?? emptyAddress();

	address.value = { ...address.value, ...billing };
}

async function submit(): Promise<void> {
	const billing = props.type === 'billing';
	const data = Object.fromEntries(ADDRESS_FIELDS.filter((field) => billing || field !== 'email').map((field) => [field, address.value[field] ?? '']));
	const updated = await updateOrder.mutateAsync({ id: props.order.id, data: { [props.type]: data } });

	if (!(await extra.save())) {
		return;
	}

	toasts.success(billing ? __('Billing address updated') : __('Shipping address updated'));
	open.value = false;
	emit('saved', updated);
}
</script>

<template>
	<Modal v-model:open="open" size="lg" :title="type === 'billing' ? __('Edit billing address') : __('Edit shipping address')">
		<form id="fd-order-address" class="fd:flex fd:flex-col fd:gap-4" @submit.prevent="submit">
			<div v-if="type === 'shipping'"><Button variant="ghost" size="sm" icon="copy" @click="copyFromBilling">{{ __('Copy billing address') }}</Button></div>
			<AddressFields v-model="address" :type="type" />
			<ExtensionFields v-model="extra.draft.value" :groups="extra.groups.value" columns />
		</form>
		<template #footer>
			<Button variant="outline" @click="open = false">{{ __('Cancel') }}</Button>
			<Button type="submit" form="fd-order-address" :loading="updateOrder.isLoading.value || extra.busy.value">{{ __('Save address') }}</Button>
		</template>
	</Modal>
</template>
