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
		<div class="fd:relative">
			<svg viewBox="0 0 200 110" class="fd:mx-auto fd:w-full fd:max-w-60" role="img" :aria-label="sprintf(__('%s of the monthly target'), percentText)">
				<path d="M 10 100 A 90 90 0 0 1 190 100" fill="none" stroke-width="14" stroke-linecap="round" class="fd:stroke-gray-100 fd:dark:stroke-gray-800" />
				<path
					d="M 10 100 A 90 90 0 0 1 190 100"
					fill="none"
					stroke-width="14"
					stroke-linecap="round"
					pathLength="100"
					:stroke-dasharray="`${Math.min(100, percent)} 100`"
					class="fd:stroke-brand-500 fd:motion-safe:transition-[stroke-dasharray] fd:motion-safe:duration-500"
				/>
			</svg>
			<p class="fd:absolute fd:inset-x-0 fd:bottom-0 fd:text-center fd:text-title-sm fd:font-bold fd:text-gray-800 fd:dark:text-white/90" aria-hidden="true">{{ percentText }}</p>
		</div>
		<p class="fd:mx-auto fd:mt-3 fd:max-w-xs fd:text-center fd:text-theme-sm fd:text-gray-500 fd:dark:text-gray-400">
			{{
				month.revenue >= month.previous
					? sprintf(__('The month is at %1$s, ahead of the %2$s last month had by this day.'), money(month.revenue, currency), money(month.previous, currency))
					: sprintf(__('The month is at %1$s, behind the %2$s last month had by this day.'), money(month.revenue, currency), money(month.previous, currency))
			}}
		</p>
		<dl class="fd:mt-5 fd:grid fd:grid-cols-3 fd:divide-x fd:divide-gray-100 fd:rounded-xl fd:bg-gray-50 fd:py-3 fd:text-center fd:dark:divide-gray-800 fd:dark:bg-white/[0.03]">
			<div v-for="item in [{ label: __('Target'), value: month.target }, { label: __('This month'), value: month.revenue }, { label: __('Today'), value: month.today }]" :key="item.label" class="fd:min-w-0 fd:px-2">
				<dt class="fd:text-theme-xs fd:text-gray-500 fd:dark:text-gray-400">{{ item.label }}</dt>
				<dd class="fd:mt-0.5 fd:truncate fd:text-theme-sm fd:font-semibold fd:text-gray-800 fd:dark:text-white/90" :title="money(item.value, currency)">{{ compactMoney(item.value, currency) }}</dd>
			</div>
		</dl>
	</div>
</template>
