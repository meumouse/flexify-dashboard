/**
 * The locale the date components write in: the language of the admin page, which is the user's
 * language in WordPress, not the browser's. A calendar in the browser's language next to a panel in
 * the user's is what the native date input did.
 */
export const dateLocale = (): string | undefined => document.documentElement.lang || undefined;

/** A period: two days written `YYYY-MM-DD`, both included. Both empty is "no period". */
export interface DateRangeValue {
	from: string;
	to: string;
}

/** A ready-made period offered beside the calendar ("Last 30 days"). */
export interface DateRangePreset extends DateRangeValue {
	/** What identifies the preset to the screen (`last_month`). */
	value: string;
	label: string;
}
