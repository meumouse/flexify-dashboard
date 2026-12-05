<script setup lang="ts">
import { computed } from 'vue';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import Icon from '@/ui/icons/Icon.vue';
import CardState from './CardState.vue';
import { money } from './shared';
import { useStoreMetrics } from './store';

/** The best sellers of the period, by revenue. */
const props = defineProps<{ dateRange?: [Date, Date] }>();

const { metrics, active, loading, error, currency } = useStoreMetrics(() => props.dateRange);
const products = computed(() => metrics.value.top_products ?? []);
</script>

<template>
	<CardState v-if="!active" state="empty" icon="store" :message="__('Activate WooCommerce to see the store metrics here.')" />
	<CardState v-else-if="loading" state="loading" />
	<CardState v-else-if="error" state="error" />
	<CardState v-else-if="!products.length" state="empty" icon="package" :message="__('Nothing sold in this period.')" />
	<!-- A column, not a grid: an auto grid track grows to the longest name and ignores the truncation. -->
	<ul v-else class="fd:flex fd:flex-col fd:gap-3">
		<li v-for="product in products" :key="product.product_id" class="fd:flex fd:items-center fd:gap-3">
			<span class="fd:flex fd:size-10 fd:shrink-0 fd:items-center fd:justify-center fd:overflow-hidden fd:rounded-lg fd:bg-gray-100 fd:dark:bg-gray-800">
				<img v-if="product.image" :src="product.image" alt="" class="fd:size-full fd:object-cover" loading="lazy" width="40" height="40" />
				<Icon v-else icon="package" :size="18" class="fd:text-gray-400" />
			</span>
			<span class="fd:min-w-0 fd:flex-1">
				<component :is="product.edit_url ? 'a' : 'span'" :href="product.edit_url" class="fd:block fd:truncate fd:text-theme-sm fd:font-medium fd:text-gray-800 fd:hover:text-ui-primary fd:dark:text-white/90">
					{{ htmlToText(product.name) }}
				</component>
				<span class="fd:block fd:text-theme-xs fd:text-gray-500 fd:dark:text-gray-400">{{ sprintf(__('%s sold'), Number(product.quantity).toLocaleString()) }}</span>
			</span>
			<span class="fd:whitespace-nowrap fd:text-theme-sm fd:font-medium fd:text-gray-800 fd:dark:text-white/90">{{ money(product.revenue, currency) }}</span>
		</li>
	</ul>
</template>
