import { afterEach, describe, expect, it, vi } from 'vitest';
import { button, stubFetch, typeInto } from '@/modules/users/testing';
import { cleanScreen, mountScreen, printBoot } from '@/../tests/screen';
import type { Term } from '@/shared/wp/termTree';
import TaxonomyApp from './TaxonomyApp.vue';
import { routes } from './routes';
import { TAXONOMY_BOOT_ID, postsWithTerm, type TaxonomyScreen } from './screen';

const term = (id: number, name: string, parent = 0, count = 0): Term => ({ id, name, slug: name.toLowerCase(), description: '', parent, count, link: `https://site.test/category/${name.toLowerCase()}/` });

const categories: TaxonomyScreen = {
	name: 'category',
	labels: { name: 'Categories', singular_name: 'Category', add_new_item: 'Add Category', edit_item: 'Edit Category', search_items: 'Search Categories', not_found: 'No categories found.', parent_item: 'Parent Category' },
	hierarchical: true,
	rest: { namespace: 'wp/v2', base: 'categories' },
	can: { edit: true, delete: true },
	default_term: 1,
	public: true,
	posts_url: 'https://site.test/wp-admin/edit.php?post_type=post',
	query_var: 'category_name',
	plugin_extras: { fields: false, columns: [] },
};

const print = (screen: TaxonomyScreen) =>
	printBoot(
		`<script type="application/json" id="${TAXONOMY_BOOT_ID}">${JSON.stringify(screen)}</script>` +
			`<script type="application/json" id="fd-screen">${JSON.stringify({ classic_url: '/wp-admin/edit-tags.php?taxonomy=category&fd_classic=1', help: { tabs: [], sidebar: '' } })}</script>`,
	);

const names = () => [...document.querySelectorAll('tbody tr')].map((row) => row.querySelector('a, span.fd\\:truncate')?.textContent?.trim());

afterEach(() => {
	vi.unstubAllGlobals();
	cleanScreen();
});

describe('taxonomy screen', () => {
	it('filters the posts list by the query var, or by taxonomy and term without one', () => {
		expect(postsWithTerm(categories, 'news')).toBe('https://site.test/wp-admin/edit.php?post_type=post&category_name=news');
		expect(postsWithTerm({ ...categories, name: 'genre', query_var: '' }, 'rock')).toBe('https://site.test/wp-admin/edit.php?post_type=post&taxonomy=genre&term=rock');
	});

	it('draws a taxonomy with levels as a tree, read whole from wp/v2', async () => {
		const sent = stubFetch(() => [term(1, 'Uncategorized'), term(2, 'Books', 0, 3), term(3, 'Fiction', 2)], 3);

		print(categories);
		await mountScreen(TaxonomyApp, routes);
		await vi.waitFor(() => expect(names()).toEqual(['Uncategorized', 'Books', 'Fiction']));

		expect(sent[0]!.url).toContain('wp/v2/categories');
		expect(sent[0]!.url).toContain('per_page=100');
		expect(document.querySelector('h1')?.textContent).toContain('Categories');
		// The default category is marked, and has no box to pick it for deletion.
		expect(document.body.textContent).toContain('Default');
		expect(document.querySelectorAll('tbody [role="checkbox"], tbody input').length).toBe(2);
		// A used term links to its posts.
		expect(document.querySelector<HTMLAnchorElement>('tbody a[href*="category_name=books"]')?.textContent).toBe('3');
	});

	it('pages a taxonomy without levels on the server, through the panel when it has no REST route', async () => {
		const sent = stubFetch(() => [term(7, 'Rock')], 1);

		print({ ...categories, name: 'genre', hierarchical: false, default_term: 0, rest: { namespace: 'flexify-dashboard/v1', base: 'terms/genre' } });
		await mountScreen(TaxonomyApp, routes);
		await vi.waitFor(() => expect(names()).toEqual(['Rock']));

		expect(sent[0]!.url).toContain('flexify-dashboard/v1/terms/genre');
		expect(sent[0]!.url).toContain('per_page=30');
	});

	it('adds a term from the dialog, under the parent chosen', async () => {
		const sent = stubFetch(({ method }) => (method === 'GET' ? [term(1, 'Uncategorized'), term(2, 'Books')] : term(9, 'Poetry', 2)), 2);

		print(categories);

		const { router } = await mountScreen(TaxonomyApp, routes);

		await vi.waitFor(() => expect(names()).toHaveLength(2));
		button('Add Category').click();
		await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('new'));
		await vi.waitFor(() => expect(document.querySelector('#fd-term-form')).not.toBeNull());

		typeInto(document.querySelector<HTMLInputElement>('#fd-term-form input')!, 'Poetry');
		await vi.waitFor(() => expect(button('Add').disabled).toBe(false));
		document.querySelector<HTMLFormElement>('#fd-term-form')!.requestSubmit();

		await vi.waitFor(() => expect(sent.some((request) => request.method === 'POST')).toBe(true));

		const post = sent.find((request) => request.method === 'POST')!;

		expect(post.url).toContain('wp/v2/categories');
		expect(post.body).toMatchObject({ name: 'Poetry', parent: 0 });
		await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('list'));
	});

	it('names what plugins add to the native screen', async () => {
		stubFetch(() => [], 0);
		print({ ...categories, plugin_extras: { fields: true, columns: ['SEO score'] } });
		await mountScreen(TaxonomyApp, routes);

		const notice = document.querySelector('[data-testid="plugin-extras"]')!;

		expect(notice.textContent).toContain('SEO score');
		expect(notice.querySelector('a')?.getAttribute('href')).toContain('fd_classic=1');
	});
});
