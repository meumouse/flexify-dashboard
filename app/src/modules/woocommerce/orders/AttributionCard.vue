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
		<dl class="fd:flex fd:flex-col fd:gap-3 fd:text-theme-sm">
			<div v-if="attribution" class="fd:flex fd:justify-between fd:gap-4">
				<dt class="fd:text-ui-muted">{{ __('Origin') }}</dt>
				<dd class="fd:min-w-0 fd:text-right fd:break-words fd:text-ui-text">{{ attribution.origin }}</dd>
			</div>
			<div v-if="attribution?.device" class="fd:flex fd:justify-between fd:gap-4">
				<dt class="fd:text-ui-muted">{{ __('Device type') }}</dt>
				<dd class="fd:flex fd:items-center fd:gap-1.5 fd:text-ui-text"><Icon :icon="deviceIcon" :size="16" class="fd:text-ui-muted" />{{ attribution.device }}</dd>
			</div>
			<div v-if="attribution?.session_pages !== null && attribution?.session_pages !== undefined" class="fd:flex fd:justify-between fd:gap-4">
				<dt class="fd:text-ui-muted">{{ __('Session page views') }}</dt>
				<dd class="fd:text-right fd:text-ui-text fd:tabular-nums">{{ attribution.session_pages.toLocaleString() }}</dd>
			</div>
			<div v-if="ipAddress" class="fd:flex fd:justify-between fd:gap-4">
				<dt class="fd:text-ui-muted">{{ __('IP address') }}</dt>
				<dd class="fd:text-right fd:break-all fd:text-ui-text">{{ ipAddress }}</dd>
			</div>
		</dl>
		<details v-if="attribution?.details.length" class="fd:group fd:mt-4 fd:border-t fd:border-ui-border fd:pt-3">
			<summary class="fd:flex fd:min-h-11 fd:cursor-pointer fd:list-none fd:items-center fd:justify-between fd:gap-2 fd:rounded-lg fd:text-theme-sm fd:font-medium fd:text-ui-primary fd:focus-visible:outline-2 fd:focus-visible:outline-ui-primary fd:[&::-webkit-details-marker]:hidden">
				<span class="fd:group-open:hidden">{{ __('Show details') }}</span>
				<span class="fd:hidden fd:group-open:inline">{{ __('Hide details') }}</span>
				<Icon icon="chevron-down" :size="16" class="fd:transition-transform fd:group-open:rotate-180" />
			</summary>
			<dl class="fd:flex fd:flex-col fd:gap-3 fd:pt-2 fd:text-theme-sm">
				<div v-for="detail in attribution.details" :key="detail.label" class="fd:flex fd:justify-between fd:gap-4">
					<dt class="fd:text-ui-muted">{{ detail.label }}</dt>
					<dd class="fd:min-w-0 fd:text-right fd:break-words fd:text-ui-text">{{ detail.value }}</dd>
				</div>
			</dl>
		</details>
	</Card>
</template>
