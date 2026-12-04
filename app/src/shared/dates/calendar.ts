/**
 * Calendar arithmetic shared by everything that draws a month or reads a day: the date pickers of
 * the kit and the editorial calendar.
 *
 * Days are local midnights, built from their parts, never parsed from text
 * (`new Date('2026-10-07')` is midnight UTC: the day before anywhere west of Greenwich). On the wire
 * and in a `v-model` a day is the string `YYYY-MM-DD`, which also sorts and compares as text.
 */

/** `2026-10-07`, in local time. */
export const isoDate = (date: Date): string =>
	`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** A `YYYY-MM-DD` day as a local midnight, or `null` for anything else — a day that does not exist (`2026-02-30`) included. */
export const parseIsoDate = (value: string | null | undefined): Date | null => {
	const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);

	if (!match) {
		return null;
	}

	const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));

	return isoDate(date) === value ? date : null;
};

export const startOfDay = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate());

export const addDays = (date: Date, days: number): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** The first day of the month `months` away. */
export const addMonths = (month: Date, months: number): Date => new Date(month.getFullYear(), month.getMonth() + months, 1);

export const sameDay = (a: Date, b: Date): boolean => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export const sameMonth = (a: Date, b: Date): boolean => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();

/**
 * The days a month view draws: always six weeks, from the start of the week the month starts in. A
 * month spans four to six rows depending on where it starts; a fixed six keeps the grid from changing
 * height under the pointer while paging through months.
 *
 * @param month Any day of the month.
 * @param weekStartsOn 0 = Sunday … 6 = Saturday.
 */
export const monthGrid = (month: Date, weekStartsOn: number): Date[] => {
	const first = new Date(month.getFullYear(), month.getMonth(), 1);
	const start = addDays(first, -((first.getDay() - weekStartsOn + 7) % 7));

	return Array.from({ length: 42 }, (_, index) => addDays(start, index));
};

/**
 * First day of the week for a locale. `weekInfo` is where the browser keeps it; Firefox does not have
 * it yet, and Sunday is what the native date input falls back to as well.
 */
export const firstDayOfWeek = (locale?: string): number => {
	try {
		const info = new Intl.Locale(locale ?? navigator.language) as Intl.Locale & { weekInfo?: { firstDay: number }; getWeekInfo?: () => { firstDay: number } };
		const firstDay = info.getWeekInfo?.().firstDay ?? info.weekInfo?.firstDay;

		// Intl counts Monday as 1 and Sunday as 7; Date counts Sunday as 0.
		return firstDay ? firstDay % 7 : 0;
	} catch {
		return 0;
	}
};

/** Weekday names in grid order, in the browser's language. */
export const weekdayNames = (weekStartsOn: number, locale?: string): { short: string; long: string }[] => {
	// 4 January 1970 was a Sunday.
	const sunday = new Date(1970, 0, 4);
	const short = new Intl.DateTimeFormat(locale, { weekday: 'short' });
	const long = new Intl.DateTimeFormat(locale, { weekday: 'long' });

	return Array.from({ length: 7 }, (_, index) => {
		const day = addDays(sunday, weekStartsOn + index);

		return { short: short.format(day), long: long.format(day) };
	});
};

/** Whether a day is inside the bounds, both included; a missing bound does not limit. */
export const isDayAllowed = (day: string, min?: string, max?: string): boolean => (!min || day >= min) && (!max || day <= max);

type DatePart = 'day' | 'month' | 'year';

const NUMERIC: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: 'numeric' };

/** The order a locale writes a numeric date in: day, month, year in Brazil; month first in the United States. */
const partOrder = (locale?: string): DatePart[] =>
	new Intl.DateTimeFormat(locale, NUMERIC)
		.formatToParts(new Date(2026, 10, 25))
		.map((part) => part.type)
		.filter((type): type is DatePart => type === 'day' || type === 'month' || type === 'year');

/** A day the way the locale types it (`25/11/2026`), or `''` for no day. */
export const formatDateField = (day: string, locale?: string): string => {
	const date = parseIsoDate(day);

	return date ? new Intl.DateTimeFormat(locale, NUMERIC).format(date) : '';
};

/** What a date field shows while empty: the pattern to type, in the locale's order (`dd/mm/yyyy`). */
export const dateFieldPattern = (locale?: string): string =>
	new Intl.DateTimeFormat(locale, NUMERIC)
		.formatToParts(new Date(2026, 10, 25))
		.map((part) => (part.type === 'day' ? 'dd' : part.type === 'month' ? 'mm' : part.type === 'year' ? 'yyyy' : part.value))
		.join('');

/**
 * Read a typed date back, in the locale's order and with any separator (`25/11/2026`, `25.11.26`,
 * `25 11 2026`). A two-digit year is in this century.
 *
 * @returns The day as `YYYY-MM-DD`, or `null` when the text is not a day that exists.
 */
export const parseDateField = (text: string, locale?: string): string | null => {
	const numbers = text.match(/\d+/g);
	const order = partOrder(locale);

	if (!numbers || numbers.length < 3 || order.length !== 3) {
		return null;
	}

	const parts = Object.fromEntries(order.map((part, index) => [part, Number(numbers[index])])) as Record<DatePart, number>;
	const year = parts.year < 100 ? 2000 + parts.year : parts.year;
	const day = `${String(year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;

	return parseIsoDate(day) ? day : null;
};

/** `14:30` from whatever was typed (`14:30`, `1430`, `9`, `9h05`), or `null` when it is not a time of day. */
export const parseTimeField = (text: string): string | null => {
	const digits = text.match(/\d+/g);

	if (!digits) {
		return null;
	}

	// "1430" typed without a separator is hours and minutes run together.
	const [hours, minutes] = digits.length === 1 && digits[0].length > 2 ? [digits[0].slice(0, -2), digits[0].slice(-2)] : [digits[0], digits[1] ?? '0'];
	const hour = Number(hours);
	const minute = Number(minutes);

	return hour < 24 && minute < 60 ? `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}` : null;
};
