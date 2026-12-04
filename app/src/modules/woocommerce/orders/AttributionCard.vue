<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import type { OrderContext } from '@/shared/woo/types';
import Card from '@/ui/Card.vue';
import Icon from '@/ui/icons/Icon.vue';

/**
 * WooCommerce's "Order attribution" box: origin, device and pages of the session, and behind
 * "Show details" the source type and the UTM parameters. The customer's IP closes the list.
 */
const props = defineProps<{ attribution: OrderContext['attribution']; ipAddress?: string }>();

const deviceIcon = computed(() => ({ mobile: 'mobile', tablet: 'tablet' })[props.attribution?.device_type ?? ''] ?? 'desktop');
</script>

<template>
	<Card :title="__('Order attribution')" data-order-card="attribution">
		<dl class="flex flex-col gap-3 text-theme-sm">
			<div v-if="attribution" class="flex justify-between gap-4">
				<dt class="text-ui-muted">{{ __('Origin') }}</dt>
				<dd class="min-w-0 text-right break-words text-ui-text">{{ attribution.origin }}</dd>
			</div>
			<div v-if="attribution?.device" class="flex justify-between gap-4">
				<dt class="text-ui-muted">{{ __('Device type') }}</dt>
				<dd class="flex items-center gap-1.5 text-ui-text"><Icon :icon="deviceIcon" :size="16" class="text-ui-muted" />{{ attribution.device }}</dd>
			</div>
			<div v-if="attribution?.session_pages !== null && attribution?.session_pages !== undefined" class="flex justify-between gap-4">
				<dt class="text-ui-muted">{{ __('Session page views') }}</dt>
				<dd class="text-right text-ui-text tabular-nums">{{ attribution.session_pages.toLocaleString() }}</dd>
			</div>
			<div v-if="ipAddress" class="flex justify-between gap-4">
				<dt class="text-ui-muted">{{ __('IP address') }}</dt>
				<dd class="text-right break-all text-ui-text">{{ ipAddress }}</dd>
			</div>
		</dl>
		<details v-if="attribution?.details.length" class="group mt-4 border-t border-ui-border pt-3">
			<summary class="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-lg text-theme-sm font-medium text-ui-primary focus-visible:outline-2 focus-visible:outline-ui-primary [&::-webkit-details-marker]:hidden">
				<span class="group-open:hidden">{{ __('Show details') }}</span>
				<span class="hidden group-open:inline">{{ __('Hide details') }}</span>
				<Icon icon="chevron-down" :size="16" class="transition-transform group-open:rotate-180" />
			</summary>
			<dl class="flex flex-col gap-3 pt-2 text-theme-sm">
				<div v-for="detail in attribution.details" :key="detail.label" class="flex justify-between gap-4">
					<dt class="text-ui-muted">{{ detail.label }}</dt>
					<dd class="min-w-0 text-right break-words text-ui-text">{{ detail.value }}</dd>
				</div>
			</dl>
		</details>
	</Card>
</template>
