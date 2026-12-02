import { describe, expect, it } from 'vitest';
import type { MenuItem } from '@/shared/menu/types';
import { pageKey, storeNav } from './storeNav';

const group = (id: string, url: string, pages: [string, string][]): MenuItem => ({
	id,
	name: id,
	url,
	notifications: null,
	icon: { kind: 'none', value: '' },
	classes: [],
	submenu: pages.map(([name, pageUrl]) => ({ id: `${id}-${name}`, name, url: pageUrl, notifications: null })),
});

const admin = 'https://loja.test/wp-admin/';
const menu: MenuItem[] = [
	group('posts', `${admin}edit.php`, [['All posts', `${admin}edit.php`]]),
	group('woocommerce', `${admin}admin.php?page=wc-admin`, [
		['Home', `${admin}admin.php?page=wc-admin`],
		['Orders', `${admin}admin.php?page=wc-orders`],
		['Customers', `${admin}admin.php?page=wc-admin&path=/customers`],
		['Settings', `${admin}admin.php?page=wc-settings`],
		['Bling', `${admin}admin.php?page=bling-sync`],
	]),
	group('products', `${admin}edit.php?post_type=product`, [
		['All products', `${admin}edit.php?post_type=product`],
		['Reviews', `${admin}edit.php?post_type=product&page=product-reviews`],
	]),
];

describe('storeNav', () => {
	it("lists the group's pages, extensions' included, and marks the current one", () => {
		const nav = storeNav(menu, `${admin}admin.php?page=bling-sync&tab=logs`);

		expect(nav.items.map((item) => item.label)).toEqual(['Home', 'Orders', 'Customers', 'Settings', 'Bling']);
		expect(nav.active).toBe('woocommerce-Bling');
	});

	it('prefers the page that matches more of the address', () => {
		expect(storeNav(menu, `${admin}admin.php?page=wc-admin&path=/customers#/user/3`).active).toBe('woocommerce-Customers');
		expect(storeNav(menu, `${admin}edit.php?post_type=product&page=product-reviews`).active).toBe('products-Reviews');
		expect(storeNav(menu, `${admin}edit.php?post_type=product#/stock`).active).toBe('products-All products');
	});

	it('is empty outside the store', () => {
		expect(storeNav(menu, `${admin}edit.php`).items).toEqual([]);
	});

	it('compares addresses without the hash or fd_classic', () => {
		expect(pageKey(`${admin}admin.php?page=wc-settings&fd_classic=1#/x`)).toBe('admin.php?page=wc-settings');
	});
});
