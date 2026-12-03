import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import { resetBoot } from '@/core/boot';
import { parseBar } from '@/shared/menu/bar';
import { pickTabs } from '@/shared/menu/tabs';
import type { MenuItem } from '@/shared/menu/types';
import SidebarMenu from './SidebarMenu.vue';
import { useColorScheme } from './useColorScheme';
import { useFavorites } from './useFavorites';
import { useWpNotices } from './useNotices';

/** A menu as `readAdminMenu()` gives it. */
const item = (id: string, name: string, url: string, submenu: MenuItem['submenu'] = []): MenuItem => ({ id, name, url, submenu, icon: { kind: 'dashicon', value: 'dashicons-admin-generic' }, classes: [] });

const storeMenu: MenuItem[] = [
	item('menu-dashboard', 'Dashboard', 'index.php'),
	{ id: 'separator1', type: 'separator' },
	item('menu-posts', 'Posts', 'edit.php', [{ id: 'posts-all', name: 'All Posts', url: 'edit.php' }]),
	item('menu-media', 'Media', 'upload.php'),
	item('toplevel_page_woocommerce', 'WooCommerce', 'admin.php?page=wc-admin', [{ id: 'wc-orders', name: 'Orders <span class="awaiting-mod">3</span>', url: 'admin.php?page=wc-orders', notifications: 3 }]),
	item('menu-products', 'Products', 'edit.php?post_type=product'),
];

beforeEach(() => {
	document.body.innerHTML = '<script id="fd-script" rest-base="https://shop.test/wp-json/" rest-nonce="n" user-id="1"></script>';
	window.localStorage.clear();
	resetBoot();
	setActivePinia(createPinia());
});

describe('tab bar destinations', () => {
	it('put a store first: dashboard, orders, products, then posts', () => {
		expect(pickTabs(storeMenu).map((tab) => [tab.label, tab.icon])).toEqual([
			['Dashboard', 'home'],
			['Orders', 'cart'],
			['Products', 'package'],
			['Posts', 'file'],
		]);
	});

	it('fall back to content when there is no store, and skip what the user cannot reach', () => {
		const blog = storeMenu.filter((entry) => !['toplevel_page_woocommerce', 'menu-products'].includes(entry.id));

		expect(pickTabs(blog).map((tab) => tab.label)).toEqual(['Dashboard', 'Posts', 'Media']);
	});

	it('keep the count of a destination, so its tab can show a dot', () => {
		expect(pickTabs(storeMenu).find((tab) => tab.label === 'Orders')?.notifications).toBe(3);
	});
});

describe('WordPress toolbar data', () => {
	it('drops what the shell shows elsewhere and survives a missing block', () => {
		const bar = parseBar({
			primary: [{ id: 'wp-admin-bar-my-account' }, { id: 'wp-admin-bar-comments' }] as never,
			secondary: [{ id: 'wp-admin-bar-search' }] as never,
		});

		expect(bar.primary.map((entry) => entry.id)).toEqual(['wp-admin-bar-comments']);
		expect(bar.secondary).toEqual([]);
		expect(parseBar(null)).toEqual({ primary: [], secondary: [] });
	});
});

describe('WordPress notices', () => {
	it('come from the JSON block, without the empty ones, and dismiss for this page view', () => {
		document.body.innerHTML += `<script type="application/json" id="fd-admin-notices">${JSON.stringify([
			{ id: 'a', type: 'warning', dismissible: true, html: '<p>Update available</p>' },
			{ id: 'b', type: 'info', dismissible: false, html: '<p> </p>' },
		])}</script>`;

		const { notices, dismiss } = useWpNotices();

		expect(notices.value.map((notice) => notice.id)).toEqual(['a']);
		dismiss('a');
		expect(notices.value).toEqual([]);
	});
});

describe('colour scheme', () => {
	it('is kept under the key and event the React screens listen to', () => {
		const heard: string[] = [];

		document.addEventListener('flexify-dashboard-theme-update', (event) => heard.push((event as CustomEvent<string>).detail));

		const { setColorScheme, isDark } = useColorScheme();

		setColorScheme('dark');

		expect(window.localStorage.getItem('uipc_theme')).toBe('dark');
		expect(heard).toEqual(['dark']);
		expect(isDark.value).toBe(true);
	});
});

describe('favourites', () => {
	it('are added once per address and removed by address', () => {
		const { favorites, add, remove, isFavorite } = useFavorites();

		add({ id: 'menu-media', name: 'Media', url: 'upload.php' });
		add({ id: 'menu-media', name: 'Media', url: 'upload.php' });

		expect(favorites.value).toHaveLength(1);
		expect(isFavorite('upload.php')).toBe(true);
		expect(JSON.parse(window.localStorage.getItem('fd-menu-favorites') ?? '[]')).toHaveLength(1);

		remove('upload.php');
		expect(isFavorite('upload.php')).toBe(false);
	});
});

describe('the menu rows', () => {
	it('show names as text, keep links and buttons apart, and open a submenu on request', async () => {
		const menu = ref(storeMenu);
		const wrapper = mount(SidebarMenu, { props: { menu: menu.value } });

		expect(wrapper.text()).toContain('WooCommerce');
		// A button inside a link is two controls in one; the rows keep them side by side.
		expect(wrapper.findAll('a button')).toHaveLength(0);

		await wrapper.find('button[aria-label="Expand WooCommerce"]').trigger('click');
		expect(wrapper.emitted('toggle')?.[0]).toEqual(['toplevel_page_woocommerce']);

		await wrapper.setProps({ menu: storeMenu.map((entry) => (entry.id === 'toplevel_page_woocommerce' ? { ...entry, open: true } : entry)) });
		await nextTick();

		// The submenu name carried WordPress's bubble markup; it is drawn as text, the count as a badge.
		expect(wrapper.text()).toContain('Orders');
		expect(wrapper.html()).not.toContain('awaiting-mod');
	});

	it('show the pages of a closed item beside it while the pointer rests there', async () => {
		vi.useFakeTimers();

		const wrapper = mount(SidebarMenu, { props: { menu: storeMenu, submenuOnHover: true } });
		// The link sits in the row, and the row in the wrapper that listens: pointerenter does not bubble.
		const row = wrapper.find('#toplevel_page_woocommerce').element.parentElement?.parentElement as HTMLElement;
		const flyout = () => wrapper.find('[data-fd-component="submenu-flyout"]');

		// With the hover style nothing opens under the item, so there is no button for it either.
		expect(wrapper.find('button[aria-label="Expand WooCommerce"]').exists()).toBe(false);
		// An arrow still marks the items that have pages, and only those.
		expect(row.querySelector('[data-fd-submenu-arrow]')).not.toBeNull();
		expect(wrapper.findAll('[data-fd-submenu-arrow]')).toHaveLength(storeMenu.filter((entry) => entry.submenu?.length).length);

		row.dispatchEvent(new Event('pointerenter'));
		await vi.advanceTimersByTimeAsync(200);

		expect(flyout().attributes('aria-label')).toBe('WooCommerce');
		expect(flyout().find('a[href$="admin.php?page=wc-orders"]').text()).toContain('Orders');
		expect(flyout().html()).not.toContain('awaiting-mod');

		// Leaving for a moment — the gap on the way to the panel — keeps it; staying away closes it.
		row.dispatchEvent(new Event('pointerleave'));
		await vi.advanceTimersByTimeAsync(100);
		row.dispatchEvent(new Event('pointerenter'));
		await vi.advanceTimersByTimeAsync(300);
		expect(flyout().exists()).toBe(true);

		row.dispatchEvent(new Event('pointerleave'));
		await vi.advanceTimersByTimeAsync(300);
		expect(flyout().exists()).toBe(false);

		vi.useRealTimers();
	});

	it('keep the pages of an open item under it, with no panel beside', async () => {
		vi.useFakeTimers();

		const menu = storeMenu.map((entry) => (entry.id === 'toplevel_page_woocommerce' ? { ...entry, open: true } : entry));
		const wrapper = mount(SidebarMenu, { props: { menu } });

		(wrapper.find('#toplevel_page_woocommerce').element.parentElement?.parentElement as HTMLElement).dispatchEvent(new Event('pointerenter'));
		await vi.advanceTimersByTimeAsync(300);

		expect(wrapper.find('[data-fd-component="submenu-flyout"]').exists()).toBe(false);

		vi.useRealTimers();
	});

	it('draw the rail of a collapsed sidebar with the name as the accessible name', () => {
		const wrapper = mount(SidebarMenu, { props: { menu: storeMenu, minified: true } });

		expect(wrapper.find('a[aria-label="Media"]').exists()).toBe(true);
	});
});
