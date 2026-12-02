<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useToasts } from '@/composables/useToasts';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Dropdown from '@/ui/Dropdown.vue';
import type { Order } from '@/shared/woo/types';
import SidePanel from '../components/SidePanel.vue';
import Thumb from '../components/Thumb.vue';
import { useUpdateOrder } from '../queries';
import { formatAddress, formatDate, itemsSubtotal, orderTitle } from './orderFormat';
import { useOrderHelpers } from './useOrderHelpers';

/** A read-only summary of an order with a status change, opened from the list without leaving it. */
const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{ order: Order | null }>();

const emit = defineEmits<{ statusChanged: []; openDetails: [order: Order] }>();

const toasts = useToasts();
const { price, statusItems, statusLabel, statusTone } = useOrderHelpers();
const updateOrder = useUpdateOrder();
const current = ref<Order | null>(props.order);

watch(
	() => props.order,
	(order) => (current.value = order),
);

const billing = computed(() => formatAddress(current.value?.billing));
const shipping = computed(() => formatAddress(current.value?.shipping));

async function changeStatus(status: string): Promise<void> {
	if (!current.value) {
		return;
	}

	const updated = await updateOrder.mutateAsync({ id: current.value.id, data: { status } });

	current.value = { ...current.value, status: updated.status };
	toasts.success(__('Order status updated'));
	emit('statusChanged');
}

function details(): void {
	if (current.value) {
		open.value = false;
		emit('openDetails', current.value);
	}
}
</script>

<template>
	<SidePanel v-model:open="open" :title="current ? orderTitle(current) : __('Order')">
		<div v-if="current" class="flex flex-col gap-6">
			<div class="flex flex-wrap items-center gap-3">
				<Badge :tone="statusTone(current.status)">{{ statusLabel(current.status) }}</Badge>
				<span class="text-theme-sm text-ui-muted">{{ formatDate(current.date_created, true) }}</span>
				<span v-if="current.payment_method_title" class="text-theme-sm text-ui-muted">
					{{ sprintf(current.date_paid ? __('Paid via %s') : __('Payment via %s'), current.payment_method_title) }}
				</span>
			</div>

			<section>
				<h2 class="mb-3 text-theme-sm font-semibold text-ui-text">{{ __('Items') }}</h2>
				<ul class="divide-y divide-ui-border rounded-xl border border-ui-border">
					<li v-for="item in current.line_items" :key="item.id" class="flex items-center gap-3 px-3 py-3">
						<Thumb :src="item.image?.src" icon="package" size="size-10" />
						<div class="min-w-0 flex-1">
							<p class="truncate text-theme-sm font-medium text-ui-text">{{ htmlToText(item.name) }}</p>
							<p class="text-theme-xs text-ui-muted">{{ item.quantity }} × {{ price(item.price, current) }}<template v-if="item.sku"> · {{ item.sku }}</template></p>
						</div>
						<span class="whitespace-nowrap text-theme-sm font-medium text-ui-text">{{ price(item.total, current) }}</span>
					</li>
				</ul>
				<dl class="mt-4 flex flex-col gap-2 text-theme-sm">
					<div class="flex justify-between text-ui-muted">
						<dt>{{ __('Subtotal') }}</dt>
						<dd>{{ price(itemsSubtotal(current), current) }}</dd>
					</div>
					<div v-if="Number(current.discount_total)" class="flex justify-between text-ui-muted">
						<dt>{{ __('Discount') }}</dt>
						<dd><bdi>-{{ price(current.discount_total, current) }}</bdi></dd>
					</div>
					<div v-if="current.shipping_lines?.length" class="flex justify-between text-ui-muted">
						<dt>{{ __('Shipping') }}</dt>
						<dd>{{ price(current.shipping_total, current) }}</dd>
					</div>
					<div v-if="Number(current.total_tax)" class="flex justify-between text-ui-muted">
						<dt>{{ __('Taxes') }}</dt>
						<dd>{{ price(current.total_tax, current) }}</dd>
					</div>
					<div class="flex justify-between border-t border-ui-border pt-2 text-theme-md font-semibold text-ui-text">
						<dt>{{ __('Total') }}</dt>
						<dd>{{ price(current.total, current) }}</dd>
					</div>
				</dl>
			</section>

			<section class="grid gap-4 sm:grid-cols-2">
				<div class="rounded-xl border border-ui-border p-4">
					<h2 class="mb-2 text-theme-sm font-semibold text-ui-text">{{ __('Billing') }}</h2>
					<p v-for="(line, index) in billing" :key="index" class="text-theme-sm text-ui-muted">{{ line }}</p>
					<a v-if="current.billing?.email" :href="`mailto:${current.billing.email}`" dir="ltr" class="mt-2 block truncate text-theme-sm text-ui-primary hover:underline">{{ current.billing.email }}</a>
					<a v-if="current.billing?.phone" :href="`tel:${current.billing.phone}`" dir="ltr" class="block text-theme-sm text-ui-primary hover:underline">{{ current.billing.phone }}</a>
				</div>
				<div class="rounded-xl border border-ui-border p-4">
					<h2 class="mb-2 text-theme-sm font-semibold text-ui-text">{{ __('Shipping') }}</h2>
					<template v-if="shipping.length">
						<p v-for="(line, index) in shipping" :key="index" class="text-theme-sm text-ui-muted">{{ line }}</p>
					</template>
					<p v-else class="text-theme-sm text-ui-muted">{{ __('No shipping address.') }}</p>
					<p v-for="line in current.shipping_lines" :key="line.id" class="mt-2 text-theme-xs text-ui-muted">{{ line.method_title }}</p>
				</div>
			</section>

			<section v-if="current.customer_note" class="rounded-xl bg-(--fd-ui-notice-warning-bg) p-4">
				<h2 class="mb-1 text-theme-sm font-semibold text-ui-text">{{ __('Customer note') }}</h2>
				<p class="whitespace-pre-line text-theme-sm text-ui-text">{{ current.customer_note }}</p>
			</section>
		</div>
		<template #footer>
			<Dropdown v-if="current" :items="statusItems(current.status)" :label="__('Change status')" align="left" sheet @select="changeStatus">
				<template #trigger="{ toggle, attrs }">
					<Button variant="outline" icon-end="chevron-down" :loading="updateOrder.isLoading.value" v-bind="attrs" @click="toggle">{{ __('Change status') }}</Button>
				</template>
			</Dropdown>
			<Button icon-end="arrow-right" @click="details">{{ __('View details') }}</Button>
		</template>
	</SidePanel>
</template>
