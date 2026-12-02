/**
 * Periods of the Analytics screens: the presets WooCommerce's own reports offer, the range each one
 * covers, the period it is compared with, and the interval the chart groups by. Dates are local
 * calendar days written `YYYY-MM-DD`; the routes take them as `after` / `before` with times.
 */

export type PeriodPreset = 'today' | 'yesterday' | 'week' | 'last_week' | 'month' | 'last_month' | 'quarter' | 'last_quarter' | 'year' | 'last_year' | 'custom';

export type CompareMode = 'previous_period' | 'previous_year';

export type Interval = 'hour' | 'day' | 'week' | 'month' | 'quarter' | 'year';

export interface DateRange {
	/** First day, `YYYY-MM-DD`. */
	from: string;
	/** Last day, `YYYY-MM-DD`, inclusive. */
	to: string;
}

export const PERIOD_PRESETS: PeriodPreset[] = ['today', 'yesterday', 'week', 'last_week', 'month', 'last_month', 'quarter', 'last_quarter', 'year', 'last_year'];

const pad = (value: number) => String(value).padStart(2, '0');

/** A date as `YYYY-MM-DD`, in local time. */
export function isoDay(date: Date): string {
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** A `YYYY-MM-DD` day as a local date at midnight. */
export function parseDay(day: string): Date {
	const [year, month, date] = day.split('-').map(Number);

	return new Date(year, (month || 1) - 1, date || 1);
}

const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** Monday of the week of a date: WooCommerce starts weeks on the store's setting; Monday is its default. */
function startOfWeek(date: Date, weekStart = 1): Date {
	const shift = (date.getDay() - weekStart + 7) % 7;

	return addDays(date, -shift);
}

/**
 * The days a preset covers on a given day. A running period ("this month") ends today, not on the
 * last day of the month: there is nothing after today to show.
 *
 * @param preset The preset.
 * @param now Today.
 * @param weekStart First day of the week, 0 Sunday to 6 Saturday.
 */
export function presetRange(preset: Exclude<PeriodPreset, 'custom'>, now = new Date(), weekStart = 1): DateRange {
	const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	const quarter = Math.floor(today.getMonth() / 3) * 3;

	switch (preset) {
		case 'today':
			return { from: isoDay(today), to: isoDay(today) };
		case 'yesterday': {
			const day = addDays(today, -1);

			return { from: isoDay(day), to: isoDay(day) };
		}
		case 'week':
			return { from: isoDay(startOfWeek(today, weekStart)), to: isoDay(today) };
		case 'last_week': {
			const start = addDays(startOfWeek(today, weekStart), -7);

			return { from: isoDay(start), to: isoDay(addDays(start, 6)) };
		}
		case 'month':
			return { from: isoDay(new Date(today.getFullYear(), today.getMonth(), 1)), to: isoDay(today) };
		case 'last_month':
			return { from: isoDay(new Date(today.getFullYear(), today.getMonth() - 1, 1)), to: isoDay(new Date(today.getFullYear(), today.getMonth(), 0)) };
		case 'quarter':
			return { from: isoDay(new Date(today.getFullYear(), quarter, 1)), to: isoDay(today) };
		case 'last_quarter':
			return { from: isoDay(new Date(today.getFullYear(), quarter - 3, 1)), to: isoDay(new Date(today.getFullYear(), quarter, 0)) };
		case 'year':
			return { from: isoDay(new Date(today.getFullYear(), 0, 1)), to: isoDay(today) };
		case 'last_year':
			return { from: isoDay(new Date(today.getFullYear() - 1, 0, 1)), to: isoDay(new Date(today.getFullYear() - 1, 11, 31)) };
	}
}

/** How many days a range covers, both ends included. */
export function rangeDays(range: DateRange): number {
	return Math.round((parseDay(range.to).getTime() - parseDay(range.from).getTime()) / 86_400_000) + 1;
}

/**
 * The range a period is compared with: the same number of days right before it, or the same days
 * a year earlier.
 */
export function compareRange(range: DateRange, mode: CompareMode): DateRange {
	if (mode === 'previous_year') {
		const from = parseDay(range.from);
		const to = parseDay(range.to);

		return {
			from: isoDay(new Date(from.getFullYear() - 1, from.getMonth(), from.getDate())),
			to: isoDay(new Date(to.getFullYear() - 1, to.getMonth(), to.getDate())),
		};
	}

	const days = rangeDays(range);
	const end = addDays(parseDay(range.from), -1);

	return { from: isoDay(addDays(end, -(days - 1))), to: isoDay(end) };
}

/** The interval a chart of the range is grouped by: hours for a day, days up to three months, then weeks, then months. */
export function intervalFor(range: DateRange): Interval {
	const days = rangeDays(range);

	if (days <= 1) return 'hour';
	if (days <= 92) return 'day';
	if (days <= 365) return 'week';

	return 'month';
}

/** `after` / `before` of a range as the Analytics routes take them (local times, whole days). */
export function rangeParams(range: DateRange): { after: string; before: string } {
	return { after: `${range.from}T00:00:00`, before: `${range.to}T23:59:59` };
}

/** Change between two values in percent, or null when there is nothing to compare with. */
export function percentChange(current: number, previous: number): number | null {
	if (!previous) {
		return current ? null : 0;
	}

	return ((current - previous) / Math.abs(previous)) * 100;
}
