/**
 * Terms of a taxonomy as a tree: the order a hierarchical taxonomy is listed in, who descends from
 * whom, and which terms may become the parent of another.
 */

/** A term as `wp/v2` (and the panel's `terms` route) answers it. */
export interface Term {
	id: number;
	name: string;
	slug: string;
	description: string;
	/** 0 at the top level. */
	parent: number;
	/** How many posts have the term. */
	count: number;
	/** Address of the term's archive on the site, or ''. */
	link: string;
}

/** A term with how deep it sits under the top level. */
export interface TermRow extends Term {
	depth: number;
}

/**
 * The terms in tree order: each parent followed by its children, the order within a level kept as
 * it came. A term whose parent is not in the list (filtered out, or deleted behind our back) is
 * listed at the top level instead of disappearing, and a cycle stops at the first repeat.
 *
 * @param terms The terms, in the order siblings should keep.
 */
export function flattenTree(terms: Term[]): TermRow[] {
	const known = new Set(terms.map((term) => term.id));
	const children = new Map<number, Term[]>();

	for (const term of terms) {
		const parent = known.has(term.parent) && term.parent !== term.id ? term.parent : 0;

		children.set(parent, [...(children.get(parent) ?? []), term]);
	}

	const rows: TermRow[] = [];
	const seen = new Set<number>();

	const walk = (parent: number, depth: number) => {
		for (const term of children.get(parent) ?? []) {
			if (seen.has(term.id)) {
				continue;
			}

			seen.add(term.id);
			rows.push({ ...term, depth });
			walk(term.id, depth + 1);
		}
	};

	walk(0, 0);

	// What a cycle left out (two terms naming each other as parent) still has to be reachable.
	for (const term of terms) {
		if (!seen.has(term.id)) {
			seen.add(term.id);
			rows.push({ ...term, depth: 0 });
			walk(term.id, 1);
		}
	}

	return rows;
}

/**
 * Ids of every term under a term, at any depth.
 *
 * @param terms All the terms.
 * @param id The term at the top.
 */
export function descendantIds(terms: Term[], id: number): number[] {
	const rows = flattenTree(terms);
	const start = rows.findIndex((row) => row.id === id);

	if (start < 0) {
		return [];
	}

	const ids: number[] = [];

	for (const row of rows.slice(start + 1)) {
		if (row.depth <= rows[start]!.depth) {
			break;
		}

		ids.push(row.id);
	}

	return ids;
}

/**
 * The terms that may be the parent of a term: all but itself and what descends from it — a term
 * under its own child is a loop.
 *
 * @param terms All the terms.
 * @param editing The term being edited, or 0 for a new one.
 * @returns The choices in tree order, the depth shown by dashes before the name.
 */
export function parentChoices(terms: Term[], editing = 0): { value: string; label: string }[] {
	const excluded = new Set(editing ? [editing, ...descendantIds(terms, editing)] : []);

	return flattenTree(terms)
		.filter((row) => !excluded.has(row.id))
		.map((row) => ({ value: String(row.id), label: `${'— '.repeat(row.depth)}${row.name}` }));
}

/**
 * The terms whose name or slug has the text, for a search over terms already loaded.
 *
 * @param terms The terms.
 * @param search What was typed; empty matches everything.
 */
export function searchTerms<T extends Term>(terms: T[], search: string): T[] {
	const needle = search.trim().toLowerCase();

	return needle ? terms.filter((term) => term.name.toLowerCase().includes(needle) || term.slug.toLowerCase().includes(needle)) : terms;
}
