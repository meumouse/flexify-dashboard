import { describe, expect, it } from 'vitest';
import { cardAt, dropTarget, reorder } from './reorder';

const ids = ['a', 'b', 'c', 'd'];

describe('reorder', () => {
	it('puts a card moving forward after the target, and one moving back before it', () => {
		expect(reorder(ids, 'a', 'c')).toEqual(['b', 'c', 'a', 'd']);
		expect(reorder(ids, 'd', 'b')).toEqual(['a', 'd', 'b', 'c']);
	});

	it('leaves the order alone for the card itself or an unknown id', () => {
		expect(reorder(ids, 'b', 'b')).toBe(ids);
		expect(reorder(ids, 'b', 'x')).toBe(ids);
	});
});

describe('cardAt', () => {
	const boxes = [
		{ id: 'a', left: 0, top: 0, width: 100, height: 50 },
		{ id: 'b', left: 124, top: 0, width: 100, height: 50 },
	];

	it('finds the card under the point, and nothing over the gap between cards', () => {
		expect(cardAt(boxes, 10, 10)).toBe('a');
		expect(cardAt(boxes, 200, 49)).toBe('b');
		expect(cardAt(boxes, 110, 10)).toBeNull();
		expect(cardAt(boxes, 10, 50)).toBeNull();
	});
});

describe('dropTarget', () => {
	it('names the card whose place the dropped card takes, so move() lands it where the preview showed', () => {
		for (const [moved, target] of [['a', 'c'], ['d', 'b'], ['b', 'a']] as const) {
			const preview = reorder(ids, moved, target);
			const dropped = dropTarget(ids, preview, moved);

			expect(dropped).not.toBeNull();
			expect(reorder(ids, moved, dropped!)).toEqual(preview);
		}
	});

	it('is null when the card ends where it started, after going there and back', () => {
		expect(dropTarget(ids, ids, 'b')).toBeNull();
		// b over d (a c d b), then back over c (a b c d).
		expect(dropTarget(ids, reorder(reorder(ids, 'b', 'd'), 'b', 'c'), 'b')).toBeNull();
		// b over d, then over a (b a c d): it does move.
		expect(dropTarget(ids, reorder(reorder(ids, 'b', 'd'), 'b', 'a'), 'b')).toBe('a');
	});

	it('is null for a card that is not in the preview', () => {
		expect(dropTarget(ids, ids, 'x')).toBeNull();
	});
});
