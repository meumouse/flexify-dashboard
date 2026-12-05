/**
 * How a user arranged the cards of a detail or editor screen: the cards they hid and the order of each
 * column. Kept in user meta by `Rest\ScreenLayout` and printed on `#fd-script` (`screen-layout`).
 *
 * The column lists hold every card the user ever placed on the screen, not only the ones on it now: a
 * card that only some orders have (a customer note) keeps its place for the next order that has it.
 */

/** A screen's two columns: the wide one and the one beside it. */
export type Column = 'main' | 'side';

/** One screen's layout as stored. A list left out is the screen's default. */
export interface StoredLayout {
	hidden?: string[];
	main?: string[];
	side?: string[];
}

/** Every screen's layout, by screen id (`order`, `product`, `post`…). */
export type ScreenLayouts = Record<string, StoredLayout>;

/** The cards of each column, in order. */
export interface Arrangement {
	main: string[];
	side: string[];
}

const LISTS = ['hidden', 'main', 'side'] as const;

const strings = (list: unknown): string[] => (Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : []);

/**
 * The map as the page printed it, with anything that is not a list of strings dropped: the attribute
 * is ours, but a broken value must cost the preference, not the screen.
 *
 * @param raw The parsed `screen-layout` attribute.
 */
export function readScreenLayouts(raw: unknown): ScreenLayouts {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
		return {};
	}

	const layouts: ScreenLayouts = {};

	for (const [screen, layout] of Object.entries(raw)) {
		if (!layout || typeof layout !== 'object' || Array.isArray(layout)) {
			continue;
		}

		const record = layout as Record<string, unknown>;
		const clean: StoredLayout = {};

		for (const list of LISTS) {
			if (Array.isArray(record[list])) {
				clean[list] = strings(record[list]);
			}
		}

		layouts[screen] = clean;
	}

	return layouts;
}

/**
 * The list with the card hidden if it showed, shown if it was hidden. A new list: the old one may be
 * what a request still in flight is sending.
 *
 * @param hidden The screen's hidden cards.
 * @param id The card to flip.
 */
export function toggleCard(hidden: readonly string[], id: string): string[] {
	return hidden.includes(id) ? hidden.filter((card) => card !== id) : [...hidden, id];
}

/**
 * The columns as the user left them, with the cards they never placed put where the screen puts them:
 * after the card that comes before them by default, in their default column. A screen without a stored
 * order is its default.
 *
 * @param defaults The screen's own order, by column.
 * @param stored What the user saved, if anything.
 */
export function arrange(defaults: Arrangement, stored: StoredLayout = {}): Arrangement {
	if (!stored.main && !stored.side) {
		return { main: [...defaults.main], side: [...defaults.side] };
	}

	const placed = new Set<string>();
	// A card in both stored lists (an edit by hand, a save cut short) stays where it is first.
	const keep = (list: string[] = []) =>
		list.filter((id) => {
			const first = !placed.has(id);

			placed.add(id);

			return first;
		});
	const result: Arrangement = { main: keep(stored.main), side: keep(stored.side) };

	for (const column of ['main', 'side'] as const) {
		const order = defaults[column];

		order.forEach((id, index) => {
			if (placed.has(id)) {
				return;
			}

			const target = result[column];
			const before = order.slice(0, index).reverse().find((other) => target.includes(other));
			const after = order.slice(index + 1).find((other) => target.includes(other));
			const at = before ? target.indexOf(before) + 1 : after ? target.indexOf(after) : target.length;

			target.splice(at, 0, id);
			placed.add(id);
		});
	}

	return result;
}

/** The arrangement without a card, and the column it was in. */
function without(layout: Arrangement, id: string): Arrangement {
	return { main: layout.main.filter((card) => card !== id), side: layout.side.filter((card) => card !== id) };
}

/**
 * The arrangement with a card put in a column, before another card or at the end.
 *
 * @param layout The current arrangement.
 * @param id The card that moves.
 * @param column Where it goes.
 * @param before The card it goes before; `null`, or a card not in that column, puts it last.
 */
export function placeCard(layout: Arrangement, id: string, column: Column, before: string | null): Arrangement {
	const next = without(layout, id);
	const index = before === null ? -1 : next[column].indexOf(before);

	next[column].splice(index < 0 ? next[column].length : index, 0, id);

	return next;
}

/** The arrangement with a card put right after another one, in that one's column. */
function placeAfter(layout: Arrangement, id: string, after: string, column: Column): Arrangement {
	const next = without(layout, id);

	next[column].splice(next[column].indexOf(after) + 1, 0, id);

	return next;
}

/** The column a card is in, if any. */
export function columnOf(layout: Arrangement, id: string): Column | null {
	return layout.main.includes(id) ? 'main' : layout.side.includes(id) ? 'side' : null;
}

/**
 * The arrangement with a card one place up or down among the cards on screen. The columns read as one
 * list, main then side — the way they stack on a phone — so the first card of the side column goes up
 * to the end of the main one, and the last of the main column goes down to the top of the side one.
 *
 * @param layout The current arrangement.
 * @param onScreen Whether a card is drawn now; the others are skipped over.
 * @param id The card that moves.
 * @param offset `-1` up, `1` down.
 * @returns The arrangement, the same object when the card is already at that end.
 */
export function stepCard(layout: Arrangement, onScreen: (id: string) => boolean, id: string, offset: -1 | 1): Arrangement {
	const column = columnOf(layout, id);
	const sequence = [...layout.main, ...layout.side].filter((card) => card === id || onScreen(card));
	const neighbour = sequence[sequence.indexOf(id) + offset];

	if (!column || !neighbour) {
		return layout;
	}

	const neighbourColumn = columnOf(layout, neighbour)!;

	if (offset < 0) {
		return neighbourColumn === column ? placeCard(layout, id, column, neighbour) : placeAfter(layout, id, neighbour, neighbourColumn);
	}

	return neighbourColumn === column ? placeAfter(layout, id, neighbour, column) : placeCard(layout, id, neighbourColumn, neighbour);
}

/**
 * The arrangement with a card moved to the other column, at the same place among the cards on screen
 * (or last, when that column is shorter).
 *
 * @param layout The current arrangement.
 * @param onScreen Whether a card is drawn now.
 * @param id The card that moves.
 */
export function crossCard(layout: Arrangement, onScreen: (id: string) => boolean, id: string): Arrangement {
	const column = columnOf(layout, id);

	if (!column) {
		return layout;
	}

	const other: Column = column === 'main' ? 'side' : 'main';
	const index = layout[column].filter((card) => card === id || onScreen(card)).indexOf(id);

	return placeCard(layout, id, other, layout[other].filter(onScreen)[index] ?? null);
}
