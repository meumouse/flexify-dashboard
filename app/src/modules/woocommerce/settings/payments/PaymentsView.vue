<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import IconButton from '@/ui/IconButton.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Switch from '@/ui/Switch.vue';
import { moveProvider, orderedProviders, type PaymentProvider } from '@/shared/woo/payments';
import { useWooApi } from '../../api';
import { useWooMutation } from '../../queries';
import { useStoreSettings } from '../store';
import { paymentKeys, useProviders } from './queries';

/**
 * Payment methods in the order checkout shows them, as WooCommerce 11 keeps it: the gateways of
 * installed plugins, then the offline methods (bank transfer, cheque, cash on delivery) as a group.
 * Each is switched on and off here, moved within its group, and configured on its own page.
 */

const settings = useStoreSettings();
const router = useRouter();
const toasts = useToasts();
const { wc, admin } = useWooApi();
const providers = useProviders();

// WooCommerce links to a gateway with `section=<id>`; open it here as it would.
onMounted(() => {
	if (settings.boot.gateway) {
		void router.replace(`/gateway/${settings.boot.gateway}`);
	}
});

const all = computed(() => orderedProviders(providers.data.value?.providers ?? [], providers.data.value?.offline_payment_methods ?? []));
const groups = computed(() =>
	[
		{ id: 'online', title: __('Payment providers'), items: all.value.filter((item) => item._type === 'gateway') },
		{ id: 'offline', title: __('Take offline payments'), items: all.value.filter((item) => item._type === 'offline_pm') },
	].filter((group) => group.items.length > 0),
);

const toggle = useWooMutation<unknown, { id: string; enabled: boolean }>(({ id, enabled }) => wc.request('PUT', `payment_gateways/${id}`, { enabled }), [paymentKeys.root]);
const reorder = useWooMutation<unknown, Record<string, number>>((orderMap) => admin.request('POST', 'settings/payments/providers/order', { order_map: orderMap }), [paymentKeys.root]);

const name = (item: PaymentProvider) => htmlToText(item.title);

async function setEnabled(item: PaymentProvider, enabled: boolean): Promise<void> {
	try {
		await toggle.mutateAsync({ id: item.id, enabled });
		toasts.success(enabled ? sprintf(__('%s is on'), name(item)) : sprintf(__('%s is off'), name(item)));
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}

function move(item: PaymentProvider, step: -1 | 1): void {
	const orderMap = moveProvider(all.value, item.id, step);

	if (orderMap) {
		void reorder.mutateAsync(orderMap);
	}
}
</script>

<template>
	<Skeleton v-if="providers.isPending.value" height="16rem" rounded="card" />
	<Card v-else-if="!groups.length">
		<EmptyState icon="credit-card" :title="__('No payment methods')" />
	</Card>
	<div v-else class="fd:flex fd:flex-col fd:gap-6">
		<Card v-for="group in groups" :key="group.id" :title="group.title" :description="group.id === 'online' ? __('Checkout offers the methods that are on, in this order.') : undefined">
			<ul class="fd:divide-y fd:divide-ui-border" :aria-label="group.title">
				<li v-for="(item, index) in group.items" :key="item.id" class="fd:flex fd:flex-wrap fd:items-center fd:gap-3 fd:py-3">
					<Switch :model-value="item.state?.enabled === true" :label="sprintf(__('%s enabled'), name(item))" @update:model-value="setEnabled(item, $event)" />
					<div class="fd:min-w-0 fd:flex-1">
						<p class="fd:truncate fd:font-medium fd:text-ui-text">{{ name(item) }}</p>
						<p class="fd:line-clamp-2 fd:text-theme-xs fd:text-ui-muted">{{ htmlToText(item.description) }}</p>
						<Badge v-if="item.state?.needs_setup" tone="warning" class="fd:mt-1">{{ __('Needs setup') }}</Badge>
						<Badge v-if="item.state?.test_mode" tone="info" class="fd:mt-1">{{ __('Test mode') }}</Badge>
					</div>
					<div class="fd:flex fd:items-center fd:gap-1">
						<IconButton icon="arrow-up" variant="ghost" :disabled="index === 0" :label="sprintf(__('Move %s up'), name(item))" @click="move(item, -1)" />
						<IconButton icon="arrow-down" variant="ghost" :disabled="index === group.items.length - 1" :label="sprintf(__('Move %s down'), name(item))" @click="move(item, 1)" />
						<Button size="sm" variant="outline" :to="`/gateway/${item.id}`" :aria-label="sprintf(__('Manage %s'), name(item))">{{ __('Manage') }}</Button>
					</div>
				</li>
			</ul>
		</Card>
	</div>
</template>
