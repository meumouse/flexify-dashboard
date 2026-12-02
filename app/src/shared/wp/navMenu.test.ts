import { describe, expect, it } from 'vitest';
import { canMove, indentRow, menuChanged, moveRow, outdentRow, removeRow, removedIds, rowPayloads, toRows, type ApiMenuItem, type MenuRow } from './navMenu';

const item = (id: number, parent: number, order: number): ApiMenuItem => ({ id, title: { rendered: `Item ${id}` }, url: `/${id}`, type: 'custom', object: '', object_id: 0, target: '', classes: [''], attr_title: '', parent, menu_order: order });

const row = (key: string, depth: number, id = 0): MenuRow => ({ key, id, title: key, url: '', type: 'custom', object: '', object_id: 0, target: '', classes: '', attr_title: '', depth });

const shape = (rows: MenuRow[]) => rows.map((entry) => `${'-'.repeat(entry.depth)}${entry.key}`);

/** home, about (team (ana)), contact */
const menu = [row('home', 0), row('about', 0), row('team', 1), row('ana', 2), row('contact', 0)];

describe('navigation menu rows', () => {
	it('reads the items in position order, children under their parent', () => {
		const rows = toRows([item(3, 1, 3), item(1, 0, 1), item(2, 0, 2), item(4, 99, 4)]);

		expect(rows.map((entry) => `${entry.depth}:${entry.id}`)).toEqual(['0:1', '1:3', '0:2', '0:4']);
	});

	it('moves a row with everything under it past its sibling', () => {
		expect(shape(moveRow(menu, 1, 1))).toEqual(['home', 'contact', 'about', '-team', '--ana']);
		expect(shape(moveRow(menu, 1, -1))).toEqual(['about', '-team', '--ana', 'home', 'contact']);
		// The first child has no sibling above it.
		expect(moveRow(menu, 2, -1)).toBe(menu);
	});

	it('indents under the sibling above, with its children', () => {
		expect(shape(indentRow(menu, 4))).toEqual(['home', 'about', '-team', '--ana', '-contact']);
		expect(shape(indentRow(menu, 1))).toEqual(['home', '-about', '--team', '---ana', 'contact']);
		expect(indentRow(menu, 0)).toBe(menu);
	});

	it('outdents to after its old parent, leaving the other children with the parent', () => {
		const rows = [row('a', 0), row('b', 1), row('c', 1), row('d', 0)];

		expect(shape(outdentRow(rows, 1))).toEqual(['a', '-c', 'b', 'd']);
		expect(outdentRow(rows, 0)).toBe(rows);
	});

	it('removes a row and lifts what was under it', () => {
		expect(shape(removeRow(menu, 1))).toEqual(['home', 'team', '-ana', 'contact']);
	});

	it('says what each row can do', () => {
		expect(canMove(menu, 0)).toEqual({ up: false, down: true, in: false, out: false });
		expect(canMove(menu, 2)).toEqual({ up: false, down: false, in: false, out: true });
		expect(canMove(menu, 4)).toEqual({ up: true, down: false, in: true, out: false });
	});

	it('numbers the rows and names each parent by its key', () => {
		const payloads = rowPayloads(menu);

		expect(payloads.map((entry) => `${entry.menu_order}:${entry.key}<${entry.parentKey}`)).toEqual(['1:home<', '2:about<', '3:team<about', '4:ana<team', '5:contact<']);
	});

	it('knows what was removed and whether anything changed', () => {
		const original = [row('a', 0, 10), row('b', 0, 11)];

		expect(removedIds(original, [original[0]!, row('new', 0)])).toEqual([11]);
		expect(menuChanged(original, [...original])).toBe(false);
		expect(menuChanged(original, moveRow(original, 0, 1))).toBe(true);
		expect(menuChanged(original, [{ ...original[0]!, title: 'A!' }, original[1]!])).toBe(true);
	});
});
