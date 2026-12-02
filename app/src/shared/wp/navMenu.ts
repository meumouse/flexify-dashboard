/**
 * A navigation menu being edited, apart from how it is drawn.
 *
 * WordPress stores each item with its parent and its position. While editing, the menu is a list in
 * the order it is shown, each row with how deep it sits; the parent of a row is the nearest row
 * above it that is one level up. Every change is arithmetic over that list, so it lives here, where
 * it can be checked.
 */

/** One row of the menu on screen. */
export interface MenuRow {
	/** Stable while editing; a new row has one before it has an id. */
	key: string;
	/** The id WordPress gave it, or 0 for a row not saved yet. */
	id: number;
	title: string;
	url: string;
	/** `custom`, `post_type` or `taxonomy`. */
	type: string;
	/** `page`, `category`… ('' for a custom link). */
	object: string;
	object_id: number;
	/** `_blank` to open in a new tab, or ''. */
	target: string;
	classes: string;
	attr_title: string;
	/** 0 at the top level. */
	depth: number;
}

/** An item as `wp/v2/menu-items` answers it (edit context). */
export interface ApiMenuItem {
	id: number;
	title: { raw?: string; rendered: string };
	url: string;
	type: string;
	object: string;
	object_id: number;
	target: string;
	classes: string[];
	attr_title: string;
	parent: number;
	menu_order: number;
}

/** How deep a menu may go; themes rarely draw more. */
export const MAX_DEPTH = 5;

/**
 * The rows of a menu, from the items of the API: by position, each parent followed by its children.
 * An item whose parent is not in the menu is shown at the top level instead of disappearing.
 */
export function toRows(items: ApiMenuItem[]): MenuRow[] {
	const sorted = [...items].sort((a, b) => a.menu_order - b.menu_order);
	const known = new Set(sorted.map((item) => item.id));
	const rows: MenuRow[] = [];
	const seen = new Set<number>();

	const walk = (parent: number, depth: number) => {
		for (const item of sorted) {
			const itemParent = known.has(item.parent) && item.parent !== item.id ? item.parent : 0;

			if (itemParent !== parent || seen.has(item.id)) {
				continue;
			}

			seen.add(item.id);
			rows.push({
				key: `item-${item.id}`,
				id: item.id,
				title: item.title.raw ?? item.title.rendered,
				url: item.url,
				type: item.type,
				object: item.object,
				object_id: item.object_id,
				target: item.target,
				classes: item.classes.filter(Boolean).join(' '),
				attr_title: item.attr_title,
				depth,
			});
			walk(item.id, depth + 1);
		}
	};

	walk(0, 0);

	return rows;
}

/** The index right after a row and everything under it. */
export function subtreeEnd(rows: MenuRow[], index: number): number {
	let end = index + 1;

	while (end < rows.length && rows[end]!.depth > rows[index]!.depth) {
		end += 1;
	}

	return end;
}

/** The index of the row a row sits under, or -1 at the top level. */
export function parentIndex(rows: MenuRow[], index: number): number {
	for (let i = index - 1; i >= 0; i--) {
		if (rows[i]!.depth < rows[index]!.depth) {
			return i;
		}
	}

	return -1;
}

/** The index of the sibling before (-1) or after (1) a row, or -1 when there is none. */
function siblingIndex(rows: MenuRow[], index: number, direction: -1 | 1): number {
	const depth = rows[index]!.depth;

	if (direction === 1) {
		const next = subtreeEnd(rows, index);

		return next < rows.length && rows[next]!.depth === depth ? next : -1;
	}

	for (let i = index - 1; i >= 0; i--) {
		if (rows[i]!.depth < depth) {
			return -1;
		}

		if (rows[i]!.depth === depth) {
			return i;
		}
	}

	return -1;
}

/** Whether a row can go up, down, in (under the row before it) or out (beside its parent). */
export function canMove(rows: MenuRow[], index: number): { up: boolean; down: boolean; in: boolean; out: boolean } {
	const row = rows[index];

	if (!row) {
		return { up: false, down: false, in: false, out: false };
	}

	const deepest = Math.max(...rows.slice(index, subtreeEnd(rows, index)).map((entry) => entry.depth));

	return {
		up: siblingIndex(rows, index, -1) >= 0,
		down: siblingIndex(rows, index, 1) >= 0,
		// Under the sibling above; a first child has no sibling to go under.
		in: siblingIndex(rows, index, -1) >= 0 && deepest < MAX_DEPTH,
		out: row.depth > 0,
	};
}

/** Swap a row, with everything under it, with the sibling before or after it. */
export function moveRow(rows: MenuRow[], index: number, direction: -1 | 1): MenuRow[] {
	const other = siblingIndex(rows, index, direction);

	if (other < 0) {
		return rows;
	}

	const [first, second] = direction === 1 ? [index, other] : [other, index];
	const next = [...rows];
	const block = next.splice(second, subtreeEnd(rows, second) - second);

	next.splice(first, 0, ...block);

	return next;
}

/** Put a row, with everything under it, under the sibling before it. */
export function indentRow(rows: MenuRow[], index: number): MenuRow[] {
	if (!canMove(rows, index).in) {
		return rows;
	}

	const end = subtreeEnd(rows, index);

	return rows.map((row, i) => (i >= index && i < end ? { ...row, depth: row.depth + 1 } : row));
}

/**
 * Take a row, with everything under it, out one level: it becomes the next sibling of its parent,
 * after the parent's other children — which stay the parent's.
 */
export function outdentRow(rows: MenuRow[], index: number): MenuRow[] {
	const parent = parentIndex(rows, index);

	if (parent < 0) {
		return rows;
	}

	const end = subtreeEnd(rows, index);
	const parentEnd = subtreeEnd(rows, parent);
	const next = [...rows];
	const block = next.splice(index, end - index).map((row) => ({ ...row, depth: row.depth - 1 }));

	next.splice(parentEnd - block.length, 0, ...block);

	return next;
}

/** Remove a row; what was under it moves up one level, into its place. */
export function removeRow(rows: MenuRow[], index: number): MenuRow[] {
	const end = subtreeEnd(rows, index);

	return rows.flatMap((row, i) => (i === index ? [] : [i > index && i < end ? { ...row, depth: row.depth - 1 } : row]));
}

/** What to send for one row: its position and parent, with what the user typed. */
export interface RowPayload {
	key: string;
	id: number;
	/** Key of the parent row, or '' at the top level; its id is only known once it is saved. */
	parentKey: string;
	menu_order: number;
	title: string;
	url: string;
	type: string;
	object: string;
	object_id: number;
	target: string;
	classes: string[];
	attr_title: string;
}

/**
 * Every row as it has to be stored, in an order that saves parents before their children.
 *
 * @param rows The menu on screen.
 */
export function rowPayloads(rows: MenuRow[]): RowPayload[] {
	return rows.map((row, index) => {
		const parent = parentIndex(rows, index);

		return {
			key: row.key,
			id: row.id,
			parentKey: parent >= 0 ? rows[parent]!.key : '',
			menu_order: index + 1,
			title: row.title.trim(),
			url: row.url.trim(),
			type: row.type,
			object: row.object,
			object_id: row.object_id,
			target: row.target,
			classes: row.classes.split(/\s+/).filter(Boolean),
			attr_title: row.attr_title.trim(),
		};
	});
}

/** Ids that were in the menu when it was read and are no longer on screen. */
export function removedIds(original: MenuRow[], current: MenuRow[]): number[] {
	const kept = new Set(current.map((row) => row.id));

	return original.filter((row) => row.id && !kept.has(row.id)).map((row) => row.id);
}

/** Whether the menu on screen differs from the one that was read. */
export function menuChanged(original: MenuRow[], current: MenuRow[]): boolean {
	return JSON.stringify(rowPayloads(original)) !== JSON.stringify(rowPayloads(current));
}
