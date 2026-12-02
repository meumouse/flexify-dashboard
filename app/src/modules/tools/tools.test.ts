import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanScreen, mountScreen, printBoot } from '@/../tests/screen';
import ToolsApp from './ToolsApp.vue';
import { TOOLS_BOOT_ID, type ToolsScreen } from './screen';

const tabs = [
	{ id: 'tools', label: 'Available Tools', url: 'https://site.test/wp-admin/tools.php' },
	{ id: 'import', label: 'Import', url: 'https://site.test/wp-admin/import.php' },
	{ id: 'export', label: 'Export', url: 'https://site.test/wp-admin/export.php' },
];

const blank = [{ path: '/', component: { template: '<i />' } }];
const print = (screen: ToolsScreen) => printBoot(`<script type="application/json" id="${TOOLS_BOOT_ID}">${JSON.stringify(screen)}</script>`);
const download = () => document.querySelector<HTMLAnchorElement>('[data-testid="export-download"]')!;

afterEach(() => {
	vi.unstubAllGlobals();
	cleanScreen();
});

describe('tools screens', () => {
	it('exports everything by default, and shows the filters of the kind chosen', async () => {
		print({
			view: 'export',
			tabs,
			download_url: 'https://site.test/wp-admin/export.php',
			types: [
				{ value: 'all', label: 'All content', filters: [] },
				{ value: 'posts', label: 'Posts', filters: ['category', 'author', 'dates', 'status'], months: [{ value: '2026-12', label: 'December 2026' }], authors: [{ value: '1', label: 'Maria (maria)' }] },
			],
			statuses: [{ value: 'publish', label: 'Published' }],
			categories: [{ value: '1', label: 'News' }],
		});
		await mountScreen(ToolsApp, blank);

		expect(document.querySelector('h1')?.textContent).toContain('Export');
		expect(download().getAttribute('href')).toBe('https://site.test/wp-admin/export.php?download=true&content=all');
		expect(document.querySelector('[data-testid="export-filters"]')).toBeNull();

		document.querySelector<HTMLInputElement>('input[type="radio"][value="posts"]')!.click();

		await vi.waitFor(() => expect(document.querySelector('[data-testid="export-filters"]')).not.toBeNull());
		expect(download().getAttribute('href')).toContain('content=posts&cat=0&post_author=0&post_status=0');
	});

	it('runs an importer that is on the site and offers to install one that is not', async () => {
		print({
			view: 'import',
			tabs,
			importers: [
				{ id: 'rss', name: 'RSS', description: 'Import posts from an RSS feed.', run_url: 'https://site.test/wp-admin/admin.php?import=rss', plugin: '', installed: true },
				{ id: 'wordpress', name: 'WordPress', description: 'Import from a WordPress export file.', run_url: '', plugin: 'wordpress-importer', installed: false },
			],
		});
		await mountScreen(ToolsApp, blank);

		const row = (id: string) => document.querySelector(`[data-importer="${id}"]`)!;

		expect(row('rss').querySelector('a')?.getAttribute('href')).toContain('import=rss');
		expect(row('wordpress').querySelector('button')?.textContent?.trim()).toBe('Install');
	});

	it('lists the tools the user may open, and names what plugins add', async () => {
		print({ view: 'tools', tabs, links: [{ id: 'site-health', url: 'https://site.test/wp-admin/site-health.php' }], plugin_tools: true });
		await mountScreen(ToolsApp, blank);

		expect([...document.querySelectorAll('[data-tool]')].map((element) => element.getAttribute('data-tool'))).toEqual(['import', 'export', 'site-health']);
		expect(document.body.textContent).toContain('Plugins add tools of their own');
	});
});
