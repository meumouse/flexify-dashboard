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
	<ul v-else class="flex flex-col gap-3">
		<li v-for="product in products" :key="product.product_id" class="flex items-center gap-3">
			<span class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-100 dark:bg-gray-800">
				<img v-if="product.image" :src="product.image" alt="" class="size-full object-cover" loading="lazy" width="40" height="40" />
				<Icon v-else icon="package" :size="18" class="text-gray-400" />
			</span>
			<span class="min-w-0 flex-1">
				<component :is="product.edit_url ? 'a' : 'span'" :href="product.edit_url" class="block truncate text-theme-sm font-medium text-gray-800 hover:text-ui-primary dark:text-white/90">
					{{ htmlToText(product.name) }}
				</component>
				<span class="block text-theme-xs text-gray-500 dark:text-gray-400">{{ sprintf(__('%s sold'), Number(product.quantity).toLocaleString()) }}</span>
			</span>
			<span class="whitespace-nowrap text-theme-sm font-medium text-gray-800 dark:text-white/90">{{ money(product.revenue, currency) }}</span>
		</li>
	</ul>
</template>
