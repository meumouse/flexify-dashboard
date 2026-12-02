import { describe, expect, it } from 'vitest';
import { descendantIds, flattenTree, parentChoices, searchTerms, type Term } from './termTree';

const term = (id: number, name: string, parent = 0): Term => ({ id, name, slug: name.toLowerCase(), description: '', parent, count: 0, link: '' });

const terms = [term(1, 'Books'), term(2, 'Fiction', 1), term(3, 'Music'), term(4, 'Crime', 2), term(5, 'Essays', 1)];

describe('term tree', () => {
	it('lists each parent followed by its children, keeping the order of siblings', () => {
		expect(flattenTree(terms).map((row) => `${row.depth}:${row.name}`)).toEqual(['0:Books', '1:Fiction', '2:Crime', '1:Essays', '0:Music']);
	});

	it('keeps a term whose parent is missing, at the top level', () => {
		expect(flattenTree([term(9, 'Orphan', 77)]).map((row) => `${row.depth}:${row.name}`)).toEqual(['0:Orphan']);
	});

	it('survives two terms naming each other as parent', () => {
		const rows = flattenTree([term(1, 'A', 2), term(2, 'B', 1)]);

		expect(rows.map((row) => row.id).sort()).toEqual([1, 2]);
	});

	it('finds everything under a term', () => {
		expect(descendantIds(terms, 1)).toEqual([2, 4, 5]);
		expect(descendantIds(terms, 3)).toEqual([]);
		expect(descendantIds(terms, 99)).toEqual([]);
	});

	it('does not offer a term or its descendants as its own parent', () => {
		expect(parentChoices(terms, 2).map((choice) => choice.label)).toEqual(['Books', '— Essays', 'Music']);
		expect(parentChoices(terms)).toHaveLength(5);
	});

	it('searches names and slugs', () => {
		expect(searchTerms(terms, ' fic ').map((found) => found.id)).toEqual([2]);
		expect(searchTerms(terms, '')).toHaveLength(5);
	});
});
