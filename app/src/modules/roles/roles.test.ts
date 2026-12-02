import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { button, mountForTest, printBootPage, settle, stubFetch } from '@/modules/users/testing';
import RolesApp from './RolesApp.vue';
import { filterGroups, slugify, toggleAll } from './roles';
import { routes } from './routes';

const CAPABILITIES = {
	all: ['read', 'edit_posts', 'manage_options'],
	grouped: { general: ['read'], posts: ['edit_posts'], settings: ['manage_options'] },
};

const ROLES = [
	{ value: 'administrator', label: 'Administrator', slug: 'administrator', name: 'Administrator', user_count: 1, capability_count: 60, is_default: true },
	{ value: 'shop_helper', label: 'Shop helper', slug: 'shop_helper', name: 'Shop helper', user_count: 2, capability_count: 3, is_default: false },
];

const respond = ({ url, method }: { url: string; method: string }) => {
	if (method !== 'GET') {
		return { success: true };
	}

	if (url.includes('role-editor/capabilities')) {
		return CAPABILITIES;
	}

	return url.includes('role-editor/role/') ? { slug: 'editor', name: 'Editor', capabilities: ['read'], user_count: 2 } : ROLES;
};

beforeEach(() => printBootPage());

afterEach(() => {
	vi.unstubAllGlobals();
	document.body.innerHTML = '';
});

describe('role helpers', () => {
	it('writes a name the way WordPress stores it', () => {
		expect(slugify('Gerente da Loja')).toBe('gerente_da_loja');
		expect(slugify('Çãó Editor!')).toBe('cao_editor');
	});

	it('keeps the groups that have a match, with only the matches', () => {
		expect(filterGroups(CAPABILITIES.grouped, 'edit')).toEqual([{ key: 'posts', label: 'Posts', list: ['edit_posts'] }]);
		expect(filterGroups(CAPABILITIES.grouped, '')).toHaveLength(3);
	});

	it('turns a whole group on and off without duplicates', () => {
		expect(toggleAll(['read'], ['read', 'edit_posts'], true)).toEqual(['read', 'edit_posts']);
		expect(toggleAll(['read', 'edit_posts'], ['edit_posts'], false)).toEqual(['read']);
	});
});

describe('roles screen', () => {
	it('lists the roles and keeps WordPress’s own from being deleted', async () => {
		stubFetch(respond);
		await mountForTest(RolesApp, routes);

		expect(document.body.textContent).toContain('Shop helper');
		expect(document.body.textContent).toContain('From WordPress');
		expect(document.body.textContent).toContain('Added here');
	});

	it('sends the whole list the role should end up with', async () => {
		const sent = stubFetch(respond);

		await mountForTest(RolesApp, routes, '/role/editor');

		const editPosts = [...document.querySelectorAll('label')].find((label) => label.textContent?.trim() === 'edit_posts')!;

		editPosts.querySelector('input')!.click();
		await settle();
		button('Save changes').click();
		await settle();

		const writes = sent.filter((request) => request.method === 'POST');

		expect(writes).toHaveLength(1);
		expect(writes[0].url).toContain('role-editor/role/editor');
		expect(writes[0].body).toEqual({ capabilities: ['read', 'edit_posts'] });
	});
});
