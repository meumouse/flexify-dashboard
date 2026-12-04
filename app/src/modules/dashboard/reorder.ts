/**
 * The arithmetic of dragging a dashboard card: the order the grid previews while the card is held,
 * which card the pointer is over, and what the drop asks the layout to do.
 */

/** A card's box in the grid's own coordinates, from layout (`offsetLeft`…), so animations do not skew it. */
export type CardBox = { id: string; left: number; top: number; width: number; height: number };

/**
 * `ids` with `moved` taken out and put where `target` is: after it when moving forward, before it
 * when moving back. The same rule as the layout's `move()`, so the preview is what the drop keeps.
 */
export function reorder(ids: string[], moved: string, target: string): string[] {
	const from = ids.indexOf(moved);
	const to = ids.indexOf(target);

	if (from < 0 || to < 0 || from === to) {
		return ids;
	}

	const next = [...ids];

	next.splice(to, 0, next.splice(from, 1)[0]!);

	return next;
}

/** The card under a point, or null over a gap. */
export function cardAt(boxes: CardBox[], x: number, y: number): string | null {
	return boxes.find((box) => x >= box.left && x < box.left + box.width && y >= box.top && y < box.top + box.height)?.id ?? null;
}

/**
 * The card whose place the dropped card takes in `original`, for the layout's `move()`; null when
 * the preview put it back where it started.
 */
export function dropTarget(original: string[], preview: string[], moved: string): string | null {
	const index = preview.indexOf(moved);
	const target = original[index];

	return index < 0 || !target || target === moved ? null : target;
}
