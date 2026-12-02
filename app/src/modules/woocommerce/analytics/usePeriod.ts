import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { compareRange, intervalFor, presetRange, type CompareMode, type DateRange, type PeriodPreset } from '@/shared/woo/reportPeriods';

/**
 * The period of the Analytics screens, kept in the address (`?period=last_month&compare=previous_year`,
 * or `?period=custom&from=…&to=…`), so a report can be bookmarked, shared and reloaded as it was.
 */
export function usePeriod() {
	const route = useRoute();
	const router = useRouter();

	const preset = computed(() => String(route.query.period ?? 'month') as PeriodPreset);
	const compare = computed(() => (route.query.compare === 'previous_year' ? 'previous_year' : 'previous_period') as CompareMode);

	const range = computed<DateRange>(() => {
		if (preset.value === 'custom' && typeof route.query.from === 'string' && typeof route.query.to === 'string') {
			return { from: route.query.from, to: route.query.to };
		}

		return presetRange(preset.value === 'custom' ? 'month' : preset.value);
	});

	const previous = computed(() => compareRange(range.value, compare.value));
	const interval = computed(() => intervalFor(range.value));

	/** Change the period; the rest of the address (page, sort) starts over. */
	function setPeriod(patch: { period?: string; compare?: string; from?: string; to?: string }): void {
		const query = { period: preset.value, compare: compare.value, ...(preset.value === 'custom' ? { from: range.value.from, to: range.value.to } : {}), ...patch };

		if (query.period !== 'custom') {
			delete (query as Record<string, unknown>).from;
			delete (query as Record<string, unknown>).to;
		}

		void router.replace({ path: route.path, query });
	}

	return { preset, compare, range, previous, interval, setPeriod };
}
