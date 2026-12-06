import { expect, test } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wp, wpSeo, wpSite } from './support/wp';

/**
 * The SEO plugins integration (`Integrations\SEO`): the same specs against each plugin the panel
 * talks to, one at a time — two of them active together is what the integration warns about.
 *
 * The specs do not install the plugins. `plugin <id>` makes one the site's only active SEO plugin
 * and remembers how the site was; a plugin that is not installed makes its specs skip, and
 * `plugin off` puts everything back.
 */

type Values = {
	title: string;
	description: string;
	focus_keyword: string;
	cornerstone: boolean;
	canonical: string;
	robots: { index: string; nofollow: boolean };
	social: { title: string; description: string; image: string };
};

/**
 * Each plugin, and how it writes "the title of the post" and "the name of the term" in a template.
 * The free All in One SEO stores nothing for a term.
 */
const PLUGINS = [
	{ id: 'rank-math', name: 'Rank Math', variable: '%title%', termVariable: '%term%' },
	{ id: 'yoast', name: 'Yoast SEO', variable: '%%title%%', termVariable: '%%term_title%%' },
	{ id: 'aioseo', name: 'All in One SEO', variable: '#post_title', termVariable: '' },
];

/** What the plugin itself stores for an object, read through WP-CLI. */
const stored = (object: 'post' | 'term', id: number) => wpSeo<{ values: Values }>('stored', object, String(id)).values;

for (const plugin of PLUGINS) {
	test.describe(plugin.name, () => {
		let available = false;

		test.beforeAll(() => {
			// The post editor is the panel's only with the setting on.
			wp('content', 'on');
			available = wpSeo<{ installed: boolean }>('plugin', plugin.id).installed && wpSeo<{ provider: string }>('check').provider === plugin.id;
		});

		test.afterAll(() => {
			wpSeo('plugin', 'off');
			wp('content', 'off');
		});

		test.beforeEach(() => {
			test.skip(!available, `${plugin.name} is not installed on this site.`);
		});

		test("a post's SEO fields are the plugin's: previewed as typed and saved with the post", async ({ page }, testInfo) => {
			const errors = collectErrors(page);
			// What is written here keeps the E2E prefix, which `content off` deletes.
			const title = `E2E SEO article ${testInfo.project.name}`;

			await openAdmin(page, 'edit.php#/new');

			const editor = page.locator('[data-fd-component="post-editor"]');
			const card = editor.getByTestId('post-seo');
			const snippetTitle = card.getByTestId('seo-snippet-title');
			const snippetDescription = card.getByTestId('seo-snippet-description');

			// The plugin's fields took the place of the panel's own three.
			await expect(card.locator(`[data-seo-plugin="${plugin.id}"]`)).toBeVisible();
			await expect(card.getByRole('textbox', { name: 'Canonical URL' })).toHaveCount(0);

			// With nothing typed the result follows the plugin's template, resolved against the form.
			await editor.getByRole('textbox', { name: 'Title', exact: true }).fill(title);
			await expect(snippetTitle).toContainText(title);

			await card.getByRole('textbox', { name: 'SEO title' }).fill(`Read ${plugin.variable} today`);
			await expect(snippetTitle).toHaveText(`Read ${title} today`);

			await card.getByRole('textbox', { name: 'Meta description' }).fill('A description typed in the panel.');
			await expect(snippetDescription).toHaveText('A description typed in the panel.');
			await expect(card.getByTestId('seo-description-counter')).toHaveText('33 of 160 characters');

			await card.getByRole('textbox', { name: 'Focus keyword' }).fill('panel');

			// What robots may do and what a shared link shows are behind tabs of the same card.
			await card.getByRole('tab', { name: 'Advanced' }).click();
			await card.getByRole('textbox', { name: 'Canonical URL' }).fill('https://example.test/original');
			await card.getByRole('combobox', { name: 'Search engines' }).click();
			await page.getByRole('option', { name: 'Hide from search results' }).click();
			await card.getByText('No follow', { exact: true }).click();

			await card.getByRole('tab', { name: 'Social' }).click();
			await card.getByRole('textbox', { name: 'Social title' }).fill('Shared from the panel');

			await expectNoHorizontalScroll(page);
			await expectAccessible(page, '#fd-posts-page');

			await page.getByRole('button', { name: 'Save draft' }).click();
			await expect(page.getByText('Draft saved')).toBeVisible();
			await expect(page).toHaveURL(/#\/edit\/\d+$/);
			await expect(page.getByText('Unsaved changes')).toHaveCount(0);

			const id = Number(/#\/edit\/(\d+)/.exec(page.url())?.[1] ?? 0);

			expect(stored('post', id)).toMatchObject({
				title: `Read ${plugin.variable} today`,
				description: 'A description typed in the panel.',
				focus_keyword: 'panel',
				canonical: 'https://example.test/original',
				robots: { index: 'noindex', nofollow: true },
				social: { title: 'Shared from the panel' },
			});

			// Opened again, the fields hold what the plugin stored and the result shows it.
			await page.reload();
			await expect(card.getByRole('textbox', { name: 'SEO title' })).toHaveValue(`Read ${plugin.variable} today`);
			await expect(snippetTitle).toHaveText(`Read ${title} today`);

			// The plugin scores in its own editor, which this post never saw.
			await expect(card.getByTestId('seo-scores')).toContainText('not analysed');

			await card.getByRole('tab', { name: 'Advanced' }).click();
			await expect(card.getByRole('textbox', { name: 'Canonical URL' })).toHaveValue('https://example.test/original');
			await expect(card.getByRole('combobox', { name: 'Search engines' })).toContainText('Hide from search results');
			await card.getByRole('tab', { name: 'General' }).click();

			// Emptied, the title goes back to the template.
			await card.getByRole('textbox', { name: 'SEO title' }).fill('');
			await expect(snippetTitle).not.toContainText('Read');
			await expect(snippetTitle).toContainText(title);
			await expect(page.getByText('Unsaved changes')).toBeVisible();
			await page.getByRole('button', { name: 'Save draft' }).click();
			await expect(page.getByText('Draft saved')).toBeVisible();

			// Only the title was sent: the rest is as it was stored.
			expect(stored('post', id)).toMatchObject({ title: '', description: 'A description typed in the panel.', canonical: 'https://example.test/original', robots: { index: 'noindex' } });
			expect(errors).toEqual([]);
		});

		test("a product's SEO fields are a card of its editor, saved with the product", async ({ page }) => {
			test.skip(!wooActive(), 'WooCommerce is off in this pass');

			const errors = collectErrors(page);
			const data = wp<{ products: { simple: number }; paths: { products: string } }>('woo-data', 'on');

			try {
				await openAdmin(page, `${data.paths.products}#/product/${data.products.simple}`);

				const card = page.getByTestId('product-seo');
				const snippetTitle = card.getByTestId('seo-snippet-title');

				await expect(card.locator(`[data-seo-plugin="${plugin.id}"]`)).toBeVisible();
				await expect(snippetTitle).toContainText('E2E Camiseta');

				await card.getByRole('textbox', { name: 'SEO title' }).fill(`Buy ${plugin.variable}`);
				await expect(snippetTitle).toHaveText('Buy E2E Camiseta');
				await expect(page.getByText('Unsaved changes')).toBeVisible();

				await expectNoHorizontalScroll(page);
				await expectAccessible(page, '#fd-products-page');

				await page.getByRole('button', { name: 'Update' }).click();
				await expect(page.getByText(/^Product saved/)).toBeVisible();
				await expect(page.getByText('Unsaved changes')).toHaveCount(0);

				expect(stored('post', data.products.simple)).toMatchObject({ title: `Buy ${plugin.variable}` });
				expect(errors).toEqual([]);
			} finally {
				wp('woo-data', 'off');
			}
		});

		test("a term's SEO fields are a part of its dialog, saved with the term", async ({ page }) => {
			const errors = collectErrors(page);

			// `taxonomy off` deletes every "E2E " term, the one added here included.
			wpSite('taxonomy', 'on');

			try {
				await openAdmin(page, 'edit-tags.php?taxonomy=category');
				await page.locator('#fd-taxonomies-page').getByRole('button', { name: /^Add/ }).click();

				const dialog = page.getByRole('dialog');
				const fields = dialog.getByTestId('term-seo');

				await dialog.getByLabel('Name').fill('E2E SEO topic');
				await expect(fields).toHaveAttribute('data-seo-plugin', plugin.id);

				if (!plugin.termVariable) {
					// Nothing to edit: the dialog says whose it is and still saves the term.
					await expect(fields.getByTestId('seo-unsupported')).toBeVisible();
					await expect(fields.getByRole('textbox', { name: 'SEO title' })).toHaveCount(0);
					await expectAccessible(page, '[data-fd-component="modal"][open]');
					expect(errors).toEqual([]);

					return;
				}

				const snippetTitle = fields.getByTestId('seo-snippet-title');

				// The name being typed is the one the template of the taxonomy shows.
				await expect(snippetTitle).toContainText('E2E SEO topic');

				await fields.getByRole('textbox', { name: 'SEO title' }).fill(`All about ${plugin.termVariable}`);
				await expect(snippetTitle).toHaveText('All about E2E SEO topic');
				await fields.getByRole('textbox', { name: 'Meta description' }).fill('What the topic gathers.');

				await expectNoHorizontalScroll(page);
				await expectAccessible(page, '[data-fd-component="modal"][open]');

				await dialog.getByRole('button', { name: 'Add', exact: true }).click();
				await expect(page.getByText('Term added')).toBeVisible();

				const added = wpSite<{ id: number }>('term', 'category', 'E2E SEO topic');

				expect(added.id).toBeGreaterThan(0);
				expect(stored('term', added.id)).toMatchObject({ title: `All about ${plugin.termVariable}`, description: 'What the topic gathers.' });
				expect(errors).toEqual([]);
			} finally {
				wpSite('taxonomy', 'off');
			}
		});

		test('the dashboard says how the published content stands with the plugin', async ({ page }) => {
			const errors = collectErrors(page);

			// The default layout, whatever the browser kept.
			await page.addInitScript(() => {
				localStorage.removeItem('flexify-dashboard:dashboard-layout:v1');
				localStorage.removeItem('flexify-dashboard:dashboard-visibility:v2');
			});

			await openAdmin(page, '?dashboard_category=analytics');

			const overview = page.getByTestId('seo-overview');

			await expect(page.getByRole('heading', { name: 'SEO', exact: true })).toBeVisible();
			await expect(overview).toContainText(plugin.name);
			await expect(overview.locator('[data-band]')).toHaveCount(4);
			await expect(overview.getByTestId('seo-overview-missing')).toHaveText(/^[\d.]+k?$/);

			await expectNoHorizontalScroll(page);
			await expectAccessible(page, '[data-fd-component="dashboard-card"]:has([data-testid="seo-overview"])');
			expect(errors).toEqual([]);
		});
	});
}
