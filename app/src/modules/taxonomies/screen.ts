import { bootJson } from '@/core/boot';

/** Id of the JSON block `TaxonomiesPage::get_boot_json()` prints next to the mount point. */
export const TAXONOMY_BOOT_ID = 'fd-taxonomies-page-data';

/** The taxonomy this page is about, as the PHP page describes it. */
export interface TaxonomyScreen {
	/** `category`, `post_tag`, or the name a plugin registered. */
	name: string;
	labels: { name: string; singular_name: string; add_new_item: string; edit_item: string; search_items: string; not_found: string; parent_item: string | null };
	hierarchical: boolean;
	/** Where its terms are read and written: `wp/v2` when the taxonomy has a route there, the panel's own otherwise. */
	rest: { namespace: string; base: string };
	can: { edit: boolean; delete: boolean };
	/** The term WordPress falls back to and refuses to delete, or 0. */
	default_term: number;
	/** Whether terms have a page on the site to link to. */
	public: boolean;
	/** The list of the posts that use the taxonomy, to be filtered by a term. */
	posts_url: string;
	query_var: string;
	/** What plugins add to the native screen that is not drawn here. */
	plugin_extras: { fields: boolean; columns: string[] };
}

const EMPTY: TaxonomyScreen = {
	name: 'category',
	labels: { name: '', singular_name: '', add_new_item: '', edit_item: '', search_items: '', not_found: '', parent_item: null },
	hierarchical: false,
	rest: { namespace: 'wp/v2', base: 'categories' },
	can: { edit: false, delete: false },
	default_term: 0,
	public: false,
	posts_url: '',
	query_var: '',
	plugin_extras: { fields: false, columns: [] },
};

/** The taxonomy of this page. */
export function taxonomyScreen(): TaxonomyScreen {
	return bootJson<TaxonomyScreen>(TAXONOMY_BOOT_ID, EMPTY);
}

/**
 * Address of the posts list showing only the posts with a term.
 *
 * @param screen The taxonomy.
 * @param slug Slug of the term.
 */
export function postsWithTerm(screen: TaxonomyScreen, slug: string): string {
	if (!screen.posts_url) {
		return '';
	}

	const address = new URL(screen.posts_url, window.location.href);

	// WordPress filters a list by `?{query_var}={slug}`, or by taxonomy and term when there is no query var.
	if (screen.query_var) {
		address.searchParams.set(screen.query_var, slug);
	} else {
		address.searchParams.set('taxonomy', screen.name);
		address.searchParams.set('term', slug);
	}

	return address.toString();
}
