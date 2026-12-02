import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { button, mountForTest, printBootPage, settle, stubFetch, typeInto, type SentRequest } from '@/modules/users/testing';
import type { MenuItem } from '@/shared/menu/types';
import MenusPage from './MenusPage.vue';
import { audienceFromSettings, describeAudience, settingsFromAudience } from './audience';
import { ARTWORK, ASSET_ICON_NAMES } from './iconNames';
import { findItem, idAt, moveItem, removeItem, restoreMissing, updateItem } from './menuEdits';
import { menuRoutes } from './routes';

/** Rearranging a menu, checked apart from how it is drawn. */

const menu = (): MenuItem[] => [
	{ id: 'dashboard', name: 'Painel', submenu: [{ id: 'home', name: 'Início', url: 'index.php' }] },
	{ id: 'posts', name: 'Posts', submenu: [] },
	{ id: 'media', name: 'Mídia', submenu: [] },
];

describe('finding an item', () => {
	it('finds one at either level', () => {
		expect(findItem(menu(), 'posts')).toEqual({ parent: 1, child: null });
		expect(findItem(menu(), 'home')).toEqual({ parent: 0, child: 0 });
		expect(findItem(menu(), 'nothing')).toBeNull();
	});

	it('says what sits at a position', () => {
		expect(idAt(menu(), { parent: 2, child: null })).toBe('media');
		expect(idAt(menu(), { parent: 0, child: 0 })).toBe('home');
		expect(idAt(menu(), { parent: 9, child: null })).toBeUndefined();
	});
});

describe('moving an item', () => {
	it('moves a top-level item past its neighbour', () => {
		expect(moveItem(menu(), { parent: 1, child: null }, -1).map((item) => item.id)).toEqual(['posts', 'dashboard', 'media']);
	});

	it('leaves the menu alone at the ends', () => {
		expect(moveItem(menu(), { parent: 0, child: null }, -1).map((item) => item.id)).toEqual(['dashboard', 'posts', 'media']);
		expect(moveItem(menu(), { parent: 2, child: null }, 1).map((item) => item.id)).toEqual(['dashboard', 'posts', 'media']);
	});

	it('moves a child within the item it belongs to', () => {
		const items = menu();
		items[0].submenu = [
			{ id: 'home', name: 'Início', url: '' },
			{ id: 'updates', name: 'Atualizações', url: '' },
		];

		expect(moveItem(items, { parent: 0, child: 1 }, -1)[0].submenu?.map((entry) => entry.id)).toEqual(['updates', 'home']);
	});
});

describe('changing an item', () => {
	it('changes only the one asked for', () => {
		const changed = updateItem(menu(), { parent: 1, child: null }, { settings: { name: 'Artigos' } });

		expect(changed[1].settings?.name).toBe('Artigos');
		expect(changed[0].settings).toBeUndefined();
	});

	it('changes a child without touching its siblings', () => {
		const changed = updateItem(menu(), { parent: 0, child: 0 }, { settings: { hidden: true } });

		expect(changed[0].submenu?.[0].settings?.hidden).toBe(true);
	});

	it('removes an item at either level', () => {
		expect(removeItem(menu(), { parent: 1, child: null }).map((item) => item.id)).toEqual(['dashboard', 'media']);
		expect(removeItem(menu(), { parent: 0, child: 0 })[0].submenu).toHaveLength(0);
	});
});

describe('what the site has gained since', () => {
	const native: MenuItem[] = [
		{ id: 'dashboard', name: 'Painel', submenu: [{ id: 'home', name: 'Início', url: '' }, { id: 'updates', name: 'Atualizações', url: '' }] },
		{ id: 'woocommerce', name: 'WooCommerce', submenu: [] },
		{ id: 'posts', name: 'Posts', submenu: [] },
	];

	it('puts back a top-level item the menu does not have', () => {
		const restored = restoreMissing([{ id: 'dashboard', name: 'Painel', submenu: [] }, { id: 'posts', name: 'Posts', submenu: [] }], native);

		expect(restored.map((item) => item.id)).toContain('woocommerce');
	});

	it('puts back a child the menu does not have', () => {
		const restored = restoreMissing([{ id: 'dashboard', name: 'Painel', submenu: [{ id: 'home', name: 'Início', url: '' }] }], native);

		expect(restored[0].submenu?.map((entry) => entry.id)).toEqual(['home', 'updates']);
	});

	it('keeps what the menu added of its own', () => {
		const restored = restoreMissing([{ id: 'fd-custom-1', name: 'Atalho', url: 'https://example.com', custom: true, submenu: [] }], native);

		expect(restored.find((item) => item.id === 'fd-custom-1')).toBeDefined();
	});
});

describe('who a menu is for', () => {
	it('writes the entries the server keeps and the shell matches', () => {
		const settings = settingsFromAudience({ everyone: false, roles: ['editor'], includeUsers: [3], excludeUsers: [7], excludeRoles: [] });

		expect(settings).toEqual({
			applies_to_everyone: false,
			includes: [
				{ type: 'role', value: 'editor' },
				{ type: 'user', id: 3 },
			],
			excludes: [{ type: 'user', id: 7 }],
		});
	});

	it('reads back what it wrote', () => {
		const audience = { everyone: false, roles: ['editor', 'author'], includeUsers: [3], excludeUsers: [7], excludeRoles: ['subscriber'] };

		expect(audienceFromSettings(settingsFromAudience(audience))).toEqual(audience);
	});

	it('still reads what the React editor wrote', () => {
		expect(audienceFromSettings({ includes: [4, 5], roles: ['shop_manager'] })).toMatchObject({ roles: ['shop_manager'], includeUsers: [4, 5] });
	});

	it('says who in a few words', () => {
		expect(describeAudience({ applies_to_everyone: true })).toBe('Everyone');
		expect(describeAudience(undefined)).toBe('Nobody yet');
		expect(describeAudience({ includes: [{ type: 'role', value: 'editor' }, { type: 'user', id: 2 }] })).toBe('1 role(s) · 1 person included');
	});
});

describe('the icons a menu item can take', () => {
	const folder = resolve(import.meta.dirname, '../../../../assets/icons');
	const files = readdirSync(folder)
		.filter((file) => file.endsWith('.svg'))
		.map((file) => file.slice(0, -4));

	it('offers every icon of the set, and only those', () => {
		expect([...ASSET_ICON_NAMES].sort()).toEqual(files.filter((name) => !ARTWORK.includes(name)).sort());
	});
});

describe('menu builder', () => {
	const MENU = {
		id: 12,
		title: { rendered: 'Loja', raw: 'Loja' },
		status: 'draft',
		modified: '2026-12-01T10:00:00',
		meta: {
			menu_items: [
				{ id: 'posts', name: 'Posts', url: 'edit.php', submenu: [] },
				{ id: 'fd-custom-1', name: 'Atalho', url: 'https://example.com', custom: true, submenu: [] },
			],
			menu_settings: { applies_to_everyone: false, includes: [{ type: 'role', value: 'editor', id: 0 }], excludes: [] },
		},
	};

	let sent: SentRequest[];

	beforeEach(() => {
		printBootPage();
		sent = stubFetch((request) => {
			if (request.url.includes('user-roles')) {
				return [{ value: 'editor', label: 'Editor' }, { value: 'author', label: 'Author' }];
			}

			if (/flexify-dashboard-menus\/\d+/.test(request.url)) {
				return MENU;
			}

			if (request.url.includes('flexify-dashboard-menus') && request.method === 'POST') {
				return { ...MENU, id: 13 };
			}

			if (request.url.includes('flexify-dashboard-menus')) {
				return [MENU];
			}

			return {};
		}, 1);
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		document.body.innerHTML = '';
	});

	it('lists the menus and who each one is for', async () => {
		const { wrapper } = await mountForTest(MenusPage, menuRoutes);

		expect(wrapper.text()).toContain('Loja');
		expect(wrapper.text()).toContain('1 role(s)');
		expect(wrapper.text()).toContain('Draft');
		wrapper.unmount();
	});

	it('creates a draft and opens it', async () => {
		const { wrapper, router } = await mountForTest(MenusPage, menuRoutes);

		button('Add menu').click();
		await settle();

		const create = sent.find((request) => request.method === 'POST' && /flexify-dashboard-menus\?/.test(request.url));

		expect(create?.body).toMatchObject({ status: 'draft', meta: { menu_items: [] } });
		await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/menu/13'));
		wrapper.unmount();
	});

	it('renames an item and saves the items and the audience in the shape the server keeps', async () => {
		const { wrapper } = await mountForTest(MenusPage, menuRoutes, '/menu/12');

		// The editor loads on demand.
		await vi.waitFor(() => button('Save'));

		expect(button('Save').disabled).toBe(true);

		button('Atalho').click();
		await settle();

		const label = [...document.querySelectorAll<HTMLLabelElement>('label')].find((element) => element.textContent?.trim() === 'Label');
		typeInto(document.getElementById(label!.htmlFor) as HTMLInputElement, 'Loja online');
		await settle();

		button('Save').click();
		await settle();

		const write = sent.find((request) => request.method === 'POST' && request.url.includes('flexify-dashboard-menus/12'));
		const body = write?.body as { meta: { menu_items: MenuItem[]; menu_settings: Record<string, unknown> } };

		expect(body.meta.menu_items.find((item) => item.id === 'fd-custom-1')?.settings?.name).toBe('Loja online');
		expect(body.meta.menu_settings).toEqual({ applies_to_everyone: false, includes: [{ type: 'role', value: 'editor' }], excludes: [] });
		wrapper.unmount();
	});
});
