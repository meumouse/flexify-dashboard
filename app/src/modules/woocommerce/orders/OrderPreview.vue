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
		<div v-if="current" class="fd:flex fd:flex-col fd:gap-6">
			<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3">
				<Badge :tone="statusTone(current.status)">{{ statusLabel(current.status) }}</Badge>
				<span class="fd:text-theme-sm fd:text-ui-muted">{{ formatDate(current.date_created, true) }}</span>
				<span v-if="current.payment_method_title" class="fd:text-theme-sm fd:text-ui-muted">
					{{ sprintf(current.date_paid ? __('Paid via %s') : __('Payment via %s'), current.payment_method_title) }}
				</span>
			</div>

			<section>
				<h2 class="fd:mb-3 fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ __('Items') }}</h2>
				<ul class="fd:divide-y fd:divide-ui-border fd:rounded-xl fd:border fd:border-ui-border">
					<li v-for="item in current.line_items" :key="item.id" class="fd:flex fd:items-center fd:gap-3 fd:px-3 fd:py-3">
						<Thumb :src="item.image?.src" icon="package" size="fd:size-10" />
						<div class="fd:min-w-0 fd:flex-1">
							<p class="fd:truncate fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ htmlToText(item.name) }}</p>
							<p class="fd:text-theme-xs fd:text-ui-muted">{{ item.quantity }} × {{ price(item.price, current) }}<template v-if="item.sku"> · {{ item.sku }}</template></p>
						</div>
						<span class="fd:whitespace-nowrap fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ price(item.total, current) }}</span>
					</li>
				</ul>
				<dl class="fd:mt-4 fd:flex fd:flex-col fd:gap-2 fd:text-theme-sm">
					<div class="fd:flex fd:justify-between fd:text-ui-muted">
						<dt>{{ __('Subtotal') }}</dt>
						<dd>{{ price(itemsSubtotal(current), current) }}</dd>
					</div>
					<div v-if="Number(current.discount_total)" class="fd:flex fd:justify-between fd:text-ui-muted">
						<dt>{{ __('Discount') }}</dt>
						<dd><bdi>-{{ price(current.discount_total, current) }}</bdi></dd>
					</div>
					<div v-if="current.shipping_lines?.length" class="fd:flex fd:justify-between fd:text-ui-muted">
						<dt>{{ __('Shipping') }}</dt>
						<dd>{{ price(current.shipping_total, current) }}</dd>
					</div>
					<div v-if="Number(current.total_tax)" class="fd:flex fd:justify-between fd:text-ui-muted">
						<dt>{{ __('Taxes') }}</dt>
						<dd>{{ price(current.total_tax, current) }}</dd>
					</div>
					<div class="fd:flex fd:justify-between fd:border-t fd:border-ui-border fd:pt-2 fd:text-theme-md fd:font-semibold fd:text-ui-text">
						<dt>{{ __('Total') }}</dt>
						<dd>{{ price(current.total, current) }}</dd>
					</div>
				</dl>
			</section>

			<section class="fd:grid fd:gap-4 fd:sm:grid-cols-2">
				<div class="fd:rounded-xl fd:border fd:border-ui-border fd:p-4">
					<h2 class="fd:mb-2 fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ __('Billing') }}</h2>
					<p v-for="(line, index) in billing" :key="index" class="fd:text-theme-sm fd:text-ui-muted">{{ line }}</p>
					<a v-if="current.billing?.email" :href="`mailto:${current.billing.email}`" dir="ltr" class="fd:mt-2 fd:block fd:truncate fd:text-theme-sm fd:text-ui-primary fd:hover:underline">{{ current.billing.email }}</a>
					<a v-if="current.billing?.phone" :href="`tel:${current.billing.phone}`" dir="ltr" class="fd:block fd:text-theme-sm fd:text-ui-primary fd:hover:underline">{{ current.billing.phone }}</a>
				</div>
				<div class="fd:rounded-xl fd:border fd:border-ui-border fd:p-4">
					<h2 class="fd:mb-2 fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ __('Shipping') }}</h2>
					<template v-if="shipping.length">
						<p v-for="(line, index) in shipping" :key="index" class="fd:text-theme-sm fd:text-ui-muted">{{ line }}</p>
					</template>
					<p v-else class="fd:text-theme-sm fd:text-ui-muted">{{ __('No shipping address.') }}</p>
					<p v-for="line in current.shipping_lines" :key="line.id" class="fd:mt-2 fd:text-theme-xs fd:text-ui-muted">{{ line.method_title }}</p>
				</div>
			</section>

			<section v-if="current.customer_note" class="fd:rounded-xl fd:bg-(--fd-ui-notice-warning-bg) fd:p-4">
				<h2 class="fd:mb-1 fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ __('Customer note') }}</h2>
				<p class="fd:whitespace-pre-line fd:text-theme-sm fd:text-ui-text">{{ current.customer_note }}</p>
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
