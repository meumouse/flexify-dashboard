import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { printBootPage } from '@/modules/users/testing';
import FrontendBar from './FrontendBar.vue';

/** The bar on the public site: back into the admin, the colour scheme, the account. */

const render = () => mount(FrontendBar, { global: { plugins: [createPinia()] }, attachTo: document.body });

beforeEach(() => {
	printBootPage(`flexify-dashboard-settings='{"logo":"https://site.test/logo.png"}'`);
	window.localStorage.clear();
});

afterEach(() => {
	document.body.innerHTML = '';
});

describe('frontend bar', () => {
	it('leads back into the admin with the site logo', () => {
		const wrapper = render();
		const home = wrapper.find('a[aria-label="Go to the dashboard"]');

		expect(home.attributes('href')).toBe('https://site.test/wp-admin/');
		expect(home.find('img').attributes('src')).toBe('https://site.test/logo.png');
		wrapper.unmount();
	});

	it('switches the colour scheme of the bar only, and remembers it', async () => {
		const wrapper = render();

		await wrapper.find('button[aria-label="Use the dark theme"]').trigger('click');

		expect(wrapper.classes()).toContain('dark');
		expect(document.body.classList.contains('dark')).toBe(false);
		expect(window.localStorage.getItem('uipc_theme')).toBe('dark');

		await wrapper.find('button[aria-label="Use the light theme"]').trigger('click');
		wrapper.unmount();
	});

	it('offers the account links', async () => {
		const wrapper = render();

		await wrapper.find('button[aria-label="Maria, your account"]').trigger('click');

		const links = wrapper.findAll('[role="menuitem"]').map((link) => link.attributes('href'));

		expect(links).toEqual(['https://site.test/wp-admin/', 'https://site.test/wp-admin/profile.php', 'https://site.test/wp-login.php?action=logout']);
		wrapper.unmount();
	});
});
