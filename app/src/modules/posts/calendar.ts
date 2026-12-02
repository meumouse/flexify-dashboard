/**
 * The arithmetic of the editorial calendar.
 *
 * Post dates come from the REST API as the site's local time with no zone (`2026-10-08T09:30:00`),
 * which is also what it takes back. They stay strings: turning them into `Date` would put them in the
 * browser's zone, and a post scheduled for 9:30 in São Paulo would move when the editor opened the
 * calendar from Lisbon. Days are local midnights, built from their parts, never parsed from text
 * (`new Date('2026-10-07')` is midnight UTC: the day before anywhere west of Greenwich).
 */

export type CalendarPost = {
	id: number;
	title: { raw?: string; rendered: string };
	status: string;
	date: string;
	link?: string;
};

/** `2026-10-07`, in local time. */
export const isoDate = (date: Date): string =>
	`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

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

/** The posts of each day, keyed `YYYY-MM-DD`, earliest first. */
export const groupByDay = (posts: CalendarPost[]): Record<string, CalendarPost[]> => {
	const days: Record<string, CalendarPost[]> = {};

	[...posts]
		.sort((a, b) => a.date.localeCompare(b.date))
		.forEach((post) => {
			(days[post.date.slice(0, 10)] ??= []).push(post);
		});

	return days;
};

/** The same time of day, on another day: what dragging a post to a cell means. */
export const rescheduledDate = (original: string, day: Date): string => `${isoDate(day)}${original.slice(10) || 'T09:00:00'}`;

/** Whether a post can be moved at all: a published post keeps its date. */
export const isMovable = (post: CalendarPost): boolean => post.status !== 'publish' && post.status !== 'private';

/**
 * Whether a post may be dropped on a day.
 *
 * A published post keeps its date: moving it would change what readers already saw, and its address
 * when the permalink has the date in it. Nothing goes into the past, because a scheduled post moved
 * to yesterday is published on the spot.
 */
export const canMoveTo = (post: CalendarPost, day: Date, today = new Date()): boolean =>
	isMovable(post) && startOfDay(day) >= startOfDay(today) && post.date.slice(0, 10) !== isoDate(day);
