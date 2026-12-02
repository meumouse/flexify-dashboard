/**
 * Timing helpers with no framework in them: one request per pause in the typing, one request at a
 * time for a bulk action.
 */

/**
 * Wait a moment after the last call before running: one request per pause, not per letter.
 *
 * @param apply What to run once the calls stop.
 * @param delay Milliseconds.
 */
export function debounce<A extends unknown[]>(apply: (...args: A) => void, delay = 300): (...args: A) => void {
	let timer: ReturnType<typeof setTimeout> | undefined;

	return (...args: A) => {
		clearTimeout(timer);
		timer = setTimeout(() => apply(...args), delay);
	};
}

/**
 * Run one request per item, one after the other, and count the failures.
 *
 * The REST API has no batch route, so a bulk action is one request per item. They run in sequence:
 * a hundred parallel writes is what takes a shared host down, and the first thing it does is refuse
 * the rest of them.
 *
 * @param items What to act on.
 * @param action The request for one item.
 * @returns How many failed; the others went through.
 */
export async function runInSequence<T>(items: readonly T[], action: (item: T) => Promise<unknown>): Promise<number> {
	let failed = 0;

	for (const item of items) {
		try {
			await action(item);
		} catch {
			failed += 1;
		}
	}

	return failed;
}

/**
 * A date and time the way the user's browser writes them, or nothing for a value that is not one.
 *
 * @param value An ISO date, as the REST API sends it.
 */
export function dateTimeText(value: string): string {
	const date = new Date(value);

	return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}
