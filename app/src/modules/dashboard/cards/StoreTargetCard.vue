<script setup lang="ts">
import { computed } from 'vue';
import { __, sprintf } from '@/core/i18n';
import { useSessionStore } from '@/stores/session';
import Button from '@/ui/Button.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Skeleton from '@/ui/Skeleton.vue';
import CardState from './CardState.vue';
import { money } from './shared';
import { compactMoney, targetProgress, useStoreMetrics } from './store';

/**
 * The calendar month against the target set in the settings (TailAdmin's "Monthly Target"): a gauge,
 * where the month stands against last month by the same day, and target, month and today in figures.
 */
const props = defineProps<{ dateRange?: [Date, Date] }>();

const session = useSessionStore();
const { metrics, active, loading, currency } = useStoreMetrics(() => props.dateRange);

const month = computed(() => metrics.value.month);
const percent = computed(() => (month.value ? targetProgress(month.value.revenue, month.value.target) : 0));
const percentText = computed(() => `${percent.value.toLocaleString(document.documentElement.lang || undefined, { maximumFractionDigits: 1 })}%`);
</script>

<template>
	<CardState v-if="!active" state="empty" icon="store" :message="__('Activate WooCommerce to see the store metrics here.')" />
	<Skeleton v-else-if="loading" height="14rem" rounded="card" />
	<EmptyState v-else-if="!month?.target" icon="bolt" :title="__('No monthly target yet')" :description="__('Set what the store aims to earn each month and this card measures the month against it.')">
		<Button size="sm" variant="outline" :href="`${session.urls.admin}admin.php?page=flexify-dashboard-settings#/?category=woocommerce`">{{ __('Set a target') }}</Button>
	</EmptyState>
	<div v-else>
		<div class="relative">
			<svg viewBox="0 0 200 110" class="mx-auto w-full max-w-60" role="img" :aria-label="sprintf(__('%s of the monthly target'), percentText)">
				<path d="M 10 100 A 90 90 0 0 1 190 100" fill="none" stroke-width="14" stroke-linecap="round" class="stroke-gray-100 dark:stroke-gray-800" />
				<path
					d="M 10 100 A 90 90 0 0 1 190 100"
					fill="none"
					stroke-width="14"
					stroke-linecap="round"
					path-length="100"
					:stroke-dasharray="`${Math.min(100, percent)} 100`"
					class="stroke-brand-500 motion-safe:transition-[stroke-dasharray] motion-safe:duration-500"
				/>
			</svg>
			<p class="absolute inset-x-0 bottom-0 text-center text-title-sm font-bold text-gray-800 dark:text-white/90" aria-hidden="true">{{ percentText }}</p>
		</div>
		<p class="mx-auto mt-3 max-w-xs text-center text-theme-sm text-gray-500 dark:text-gray-400">
			{{
				month.revenue >= month.previous
					? sprintf(__('The month is at %1$s, ahead of the %2$s last month had by this day.'), money(month.revenue, currency), money(month.previous, currency))
					: sprintf(__('The month is at %1$s, behind the %2$s last month had by this day.'), money(month.revenue, currency), money(month.previous, currency))
			}}
		</p>
		<dl class="mt-5 grid grid-cols-3 divide-x divide-gray-100 rounded-xl bg-gray-50 py-3 text-center dark:divide-gray-800 dark:bg-white/[0.03]">
			<div v-for="item in [{ label: __('Target'), value: month.target }, { label: __('This month'), value: month.revenue }, { label: __('Today'), value: month.today }]" :key="item.label" class="min-w-0 px-2">
				<dt class="text-theme-xs text-gray-500 dark:text-gray-400">{{ item.label }}</dt>
				<dd class="mt-0.5 truncate text-theme-sm font-semibold text-gray-800 dark:text-white/90" :title="money(item.value, currency)">{{ compactMoney(item.value, currency) }}</dd>
			</div>
		</dl>
	</div>
</template>
