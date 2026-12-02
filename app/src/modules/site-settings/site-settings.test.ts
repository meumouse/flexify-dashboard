import { afterEach, describe, expect, it, vi } from 'vitest';
import { button, stubFetch, typeInto } from '@/modules/users/testing';
import { cleanScreen, mountScreen, printBoot } from '@/../tests/screen';
import type { SettingsField } from '@/shared/settings/schema';
import SiteSettingsApp from './SiteSettingsApp.vue';
import { SITE_SETTINGS_BOOT_ID, type SiteSettingsBoot } from './store';

const field = (id: string, extra: Partial<SettingsField> = {}): SettingsField => ({ id, label: id, type: 'text', value: '', save: { adapter: 'form_post', name: id }, drawn: true, ...extra });

const boot = (fields: SettingsField[], pluginFields: string[] = []): SiteSettingsBoot => ({
	screen: 'general',
	tabs: [
		{ id: 'general', label: 'General', url: 'https://site.test/wp-admin/options-general.php' },
		{ id: 'reading', label: 'Reading', url: 'https://site.test/wp-admin/options-reading.php' },
	],
	schema: { groups: [{ id: 'site', title: 'Site identity', description: '', fields }] },
	plugin_fields: pluginFields,
});

const print = (data: SiteSettingsBoot) =>
	printBoot(
		`<script type="application/json" id="${SITE_SETTINGS_BOOT_ID}">${JSON.stringify(data)}</script>` +
			`<script type="application/json" id="fd-screen">${JSON.stringify({ classic_url: '/wp-admin/options-general.php?fd_classic=1', help: { tabs: [], sidebar: '' } })}</script>`,
	);

const input = (id: string) => document.querySelector<HTMLInputElement>(`[data-setting="${id}"] input`)!;

afterEach(() => {
	vi.unstubAllGlobals();
	cleanScreen();
});

describe('site settings screen', () => {
	it('draws the screen from the schema, with the other screens as links', async () => {
		print(boot([field('blogname', { label: 'Site Title', value: 'Loja' })]));
		await mountScreen(SiteSettingsApp, [{ path: '/', component: { template: '<i />' } }]);

		expect(document.querySelector('h1')?.textContent).toContain('General');
		expect(input('blogname').value).toBe('Loja');
		expect(document.querySelector<HTMLAnchorElement>('a[href$="options-reading.php"]')).not.toBeNull();
		expect(button('Save changes').disabled).toBe(true);
	});

	it('saves through the route and shows what the site stored', async () => {
		const stored = boot([field('blogname', { label: 'Site Title', value: 'Nova loja' })]);
		const sent = stubFetch(() => ({ ...stored, errors: [], reload: false }));

		print(boot([field('blogname', { label: 'Site Title', value: 'Loja' })]));
		await mountScreen(SiteSettingsApp, [{ path: '/', component: { template: '<i />' } }]);

		typeInto(input('blogname'), 'Nova loja ');
		await vi.waitFor(() => expect(button('Save changes').disabled).toBe(false));
		button('Save changes').click();

		await vi.waitFor(() => expect(sent).toHaveLength(1));
		expect(sent[0]!.url).toContain('flexify-dashboard/v1/site-settings/general');
		expect(sent[0]!.body).toEqual({ values: { blogname: 'Nova loja ' } });
		await vi.waitFor(() => expect(input('blogname').value).toBe('Nova loja'));
	});

	it('puts the message of a refused field under it', async () => {
		const fields = [field('new_admin_email', { label: 'Administration Email Address', type: 'email', value: 'a@site.test' })];

		stubFetch(() => ({ ...boot(fields), errors: { new_admin_email: 'The e-mail address is not valid.' }, reload: false }));
		print(boot(fields));
		await mountScreen(SiteSettingsApp, [{ path: '/', component: { template: '<i />' } }]);

		typeInto(input('new_admin_email'), 'nope');
		await vi.waitFor(() => expect(button('Save changes').disabled).toBe(false));
		button('Save changes').click();

		await vi.waitFor(() => expect(document.querySelector('[data-setting="new_admin_email"]')?.textContent).toContain('The e-mail address is not valid.'));
	});

	it('builds a custom permalink structure from its tags', async () => {
		const structure = field('permalink_structure', {
			type: 'preset',
			value: '/e2e',
			options: [{ value: '/%postname%/', label: 'Post name' }],
			customAttributes: { tags: ['%year%', '%postname%'] },
		});

		print({ ...boot([structure]), screen: 'permalink' });
		await mountScreen(SiteSettingsApp, [{ path: '/', component: { template: '<i />' } }]);

		// A stored value that is no preset opens as "Custom", with the tags to build from.
		expect(input('permalink_structure').value).toBe('/e2e');
		button('%postname%').click();

		await vi.waitFor(() => expect(input('permalink_structure').value).toBe('/e2e/%postname%/'));
		expect(button('%postname%').disabled).toBe(true);
	});

	it('creates the privacy page and shows the links to it', async () => {
		const privacy = { ...boot([field('wp_page_for_privacy_policy', { type: 'select', value: '0', options: [{ value: '0', label: 'Select' }] })]), screen: 'privacy', privacy_page: null };
		const page = { id: 9, title: 'Privacy Policy', status: 'draft', edit_url: 'https://site.test/wp-admin/post.php?post=9&action=edit', view_url: 'https://site.test/?page_id=9&preview=true' };
		const sent = stubFetch(() => ({ ...privacy, privacy_page: page }));

		print({ ...privacy, privacy_guide: [{ source: 'WordPress', content: '<p>Who we are</p>' }] });
		await mountScreen(SiteSettingsApp, [{ path: '/', component: { template: '<i />' } }]);

		expect(document.querySelector('[data-testid="privacy-page"]')?.textContent).toContain('No privacy policy page yet');
		button('Create a new page').click();

		await vi.waitFor(() => expect(sent[0]?.url).toContain('site-settings/privacy/page'));
		await vi.waitFor(() => expect(document.querySelector<HTMLAnchorElement>('[data-testid="privacy-page"] a[href*="post=9"]')).not.toBeNull());
		// The guide came with the page, not with the answer, and is still there.
		expect(document.querySelector('[data-testid="privacy-guide"]')?.textContent).toContain('WordPress');
	});

	it('names what plugins added to the native screen and links to it', async () => {
		print(boot([field('blogname')], ['Cookie banner']));
		await mountScreen(SiteSettingsApp, [{ path: '/', component: { template: '<i />' } }]);

		const notice = document.querySelector('[data-testid="plugin-fields"]')!;

		expect(notice.textContent).toContain('Cookie banner');
		expect(notice.querySelector('a')?.getAttribute('href')).toBe('/wp-admin/options-general.php?fd_classic=1');
	});
});
