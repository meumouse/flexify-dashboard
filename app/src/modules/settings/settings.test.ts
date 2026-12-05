// The schema translates through a global while it is evaluated.
import '@/core/globals';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { button, mountForTest, printBootPage, settle, stubFetch, type SentRequest } from '@/modules/users/testing';
import { groupCategories, settingsCategories } from './categories';
import SettingsPage from './SettingsPage.vue';
import { settingsRoutes } from './routes';
import {
	SAVED_ELSEWHERE,
	asPairs,
	fromStored,
	googleFontUrl,
	hasChanges,
	isApplicable,
	linesToList,
	matchesSearch,
	normaliseSiteUrl,
	settingDefinitions,
	settingsToSave,
	toggleWeight,
	visibleSettings,
	type SettingDefinition,
} from './schema';

const setting = (overrides: Partial<SettingDefinition> = {}): SettingDefinition => ({
	id: 'thing',
	category: 'general',
	type: 'toggle',
	label: 'A thing',
	description: 'It does something',
	...overrides,
});

describe('finding a setting', () => {
	it('searches the label, the description and the key', () => {
		expect(matchesSearch(setting(), 'thing')).toBe(true);
		expect(matchesSearch(setting(), 'something')).toBe(true);
		expect(matchesSearch(setting({ id: 'enable_turnstyle' }), 'turnstyle')).toBe(true);
		expect(matchesSearch(setting(), 'woocommerce')).toBe(false);
	});

	it('looks through every section when searching, and only the chosen one otherwise', () => {
		const definitions = [setting({ id: 'a', category: 'general', label: 'Logo' }), setting({ id: 'b', category: 'theme', label: 'Dark logo' })];

		expect(visibleSettings(definitions, {}, 'general', '').map((entry) => entry.id)).toEqual(['a']);
		expect(visibleSettings(definitions, {}, 'general', 'logo').map((entry) => entry.id)).toEqual(['a', 'b']);
	});
});

describe('when a setting applies', () => {
	it('shows one with no condition', () => {
		expect(isApplicable(setting(), {})).toBe(true);
	});

	it('asks the condition about the settings as they are now', () => {
		const conditional = setting({ condition: (settings) => settings.style_login === true });

		expect(isApplicable(conditional, { style_login: true })).toBe(true);
		expect(isApplicable(conditional, { style_login: false })).toBe(false);
	});

	it('hides one whose condition throws rather than breaking the screen', () => {
		const broken = setting({
			condition: () => {
				throw new Error('nope');
			},
		});

		expect(isApplicable(broken, {})).toBe(false);
	});
});

describe('what goes to the server', () => {
	it('leaves out what other endpoints encrypt', () => {
		const payload = settingsToSave({ logo: 'a.png', google_recaptcha_secret_key: 'secret', google_analytics_service_account: '{}' });

		expect(payload).toEqual({ logo: 'a.png' });
	});

	it('shows the CSS as it was written, not as WordPress stored it', () => {
		expect(fromStored({ custom_css: '&lt;style&gt; a &gt; b {}' }).custom_css).toBe('<style> a > b {}');
	});

	it('takes the sidebar as resizable on a site that never chose', () => {
		expect(fromStored({}).sidebar_resizable).toBe(true);
		expect(fromStored({ sidebar_resizable: false }).sidebar_resizable).toBe(false);
	});

	it('only counts a real difference as a change', () => {
		expect(hasChanges({ a: [1, 2] }, { a: [1, 2] })).toBe(false);
		expect(hasChanges({ a: [2, 1] }, { a: [1, 2] })).toBe(true);
		expect(hasChanges(null, { a: 1 })).toBe(false);
	});
});

describe('helpers', () => {
	it('reads a site address however it was typed', () => {
		expect(normaliseSiteUrl('outro-site.com')).toBe('https://outro-site.com');
		expect(normaliseSiteUrl('https://outro-site.com/')).toBe('https://outro-site.com');
		expect(normaliseSiteUrl('  ')).toBeNull();
	});

	it('builds the stylesheet Google serves', () => {
		expect(googleFontUrl('Plus Jakarta Sans', ['700', '400'])).toContain('family=Plus+Jakarta+Sans:wght@400;700');
	});

	it('never leaves a font without a weight', () => {
		expect(toggleWeight(['400'], '400')).toEqual(['400']);
		expect(toggleWeight(['400'], '700')).toEqual(['400', '700']);
	});

	it('reads the text replacements and the stylesheet list however they were stored', () => {
		expect(asPairs([['a', 'b'], 'junk'])).toEqual([
			['a', 'b'],
			['', ''],
		]);
		expect(asPairs(null)).toEqual([]);
		expect(linesToList(' https://a.test/x.css \n\nhttps://b.test/y.css')).toEqual(['https://a.test/x.css', 'https://b.test/y.css']);
	});
});

describe('settings sections', () => {
	it('bunches the sections under their group, in order and with none left out', () => {
		const categories = settingsCategories();
		const groups = groupCategories(categories);

		expect(groups.map((entry) => entry.group)).toEqual(['General', 'Appearance', 'Content', 'Store', 'Data and security']);
		expect(groups.flatMap((entry) => entry.items)).toEqual(categories);
	});

	it('has a section for every category the schema uses', () => {
		const sections = new Set(settingsCategories().map((category) => category.value));

		settingDefinitions().forEach((definition) => expect(sections, definition.id).toContain(definition.category));
	});
});

describe('settings screen', () => {
	const STORED = {
		use_classic_post_tables: false,
		enable_activity_logger: false,
		sidebar_resizable: false,
		custom_css: '&lt;style&gt;',
		google_recaptcha_secret_key: 'stored-secret',
	};

	let sent: SentRequest[];

	beforeEach(() => {
		printBootPage();
		sent = stubFetch((request) => (request.url.includes('wp/v2/settings') && request.method === 'GET' ? { flexify_dashboard_settings: STORED } : {}));
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		document.body.innerHTML = '';
	});

	it('shows the settings of the chosen section', async () => {
		const { wrapper } = await mountForTest(SettingsPage, settingsRoutes);

		expect(wrapper.text()).toContain('Licence key');
		wrapper.unmount();
	});

	it('keeps out of the way of what other endpoints encrypt', async () => {
		const { wrapper } = await mountForTest(SettingsPage, settingsRoutes, '/?category=menu');

		button('Resizable sidebar').click();
		await settle();
		button('Save').click();
		await settle();

		const write = sent.find((request) => request.method === 'POST' && request.url.includes('wp/v2/settings'));
		const saved = (write?.body as { flexify_dashboard_settings: Record<string, unknown> }).flexify_dashboard_settings;

		expect(saved.sidebar_resizable).toBe(true);
		SAVED_ELSEWHERE.forEach((key) => expect(saved).not.toHaveProperty(key));
		wrapper.unmount();
	});

	it('shows what was written in the CSS, not what WordPress stored', async () => {
		const { wrapper } = await mountForTest(SettingsPage, settingsRoutes, '/?category=theme');
		const css = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Custom css"]');

		expect(css?.value).toBe('<style>');
		wrapper.unmount();
	});

	it('shows the save bar only while there is something to save, and discards back to what is stored', async () => {
		const { wrapper } = await mountForTest(SettingsPage, settingsRoutes, '/?category=menu');

		expect(wrapper.text()).not.toContain('Unsaved changes');

		button('Resizable sidebar').click();
		await settle();
		expect(wrapper.text()).toContain('Unsaved changes');
		expect(button('Resizable sidebar').getAttribute('aria-checked')).toBe('true');

		button('Discard').click();
		await settle();
		expect(wrapper.text()).not.toContain('Unsaved changes');
		expect(button('Resizable sidebar').getAttribute('aria-checked')).toBe('false');
		wrapper.unmount();
	});

	it('finds a setting in any section from the search in the address', async () => {
		const { wrapper } = await mountForTest(SettingsPage, settingsRoutes, '/?search=resizable');

		expect(wrapper.text()).toContain('Resizable sidebar');
		expect(wrapper.text()).not.toContain('Licence key');
		wrapper.unmount();
	});
});
