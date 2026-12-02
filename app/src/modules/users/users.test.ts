import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { useConfirmStore } from '@/composables/useConfirm';
import Select from '@/ui/Select.vue';
import UsersApp from './UsersApp.vue';
import type { User } from './api';
import { routes } from './routes';
import { button, mountForTest, printBootPage, settle, stubFetch } from './testing';
import { readFilters, filtersToQuery } from '@/composables/useRouteFilters';
;
import { exportRow, generatePassword, guessMapping, rowToUser } from './users';

const user = (id: number, name: string, roles: string[]): User => ({
	id,
	name,
	slug: name.toLowerCase(),
	email: `${name.toLowerCase()}@example.com`,
	first_name: name,
	last_name: 'Silva',
	url: '',
	description: '',
	link: '#',
	roles,
	registered_date: '2026-01-10T10:00:00',
	avatar_urls: {},
});

const people = [user(1, 'Maria', ['administrator']), user(2, 'Joao', ['customer'])];
const roles = [
	{ value: 'administrator', label: 'Administrador' },
	{ value: 'customer', label: 'Cliente' },
];

/** The REST API of the users screen, answered from the lists above. */
const respond = ({ url, method }: { url: string; method: string }) => {
	if (url.includes('user-roles')) {
		return roles;
	}

	if (url.includes('/sessions')) {
		return method === 'DELETE' ? { count: 0, last_login: null } : { count: 2, last_login: '2026-10-07T12:00:00Z' };
	}

	const single = url.match(/users\/(\d+)\?/);

	return single ? people.find((person) => person.id === Number(single[1])) : people;
};

beforeEach(() => printBootPage());

afterEach(() => {
	vi.unstubAllGlobals();
	document.body.innerHTML = '';
});

describe('import mapping', () => {
	it('matches the headings a spreadsheet actually has', () => {
		expect(guessMapping(['User Login', 'E-mail', 'Display Name', 'Nothing'])).toEqual({
			'User Login': 'username',
			'E-mail': 'email',
			'Display Name': 'name',
		});
	});

	it('gives a field to one heading only', () => {
		const mapping = guessMapping(['email', 'Email Address']);

		expect(Object.values(mapping).filter((field) => field === 'email')).toHaveLength(1);
	});

	it('turns a row into a user, with a password nobody knows and the chosen role', () => {
		const body = rowToUser({ Login: 'ana', Mail: 'ana@example.com', Role: 'editor; author' }, { Login: 'username', Mail: 'email', Role: 'roles' }, { role: 'subscriber', useFileRoles: false });

		expect(body).toMatchObject({ username: 'ana', email: 'ana@example.com', roles: ['subscriber'] });
		expect(String(body.password)).toHaveLength(20);
		expect(rowToUser({ Role: 'editor; author' }, { Role: 'roles' }, { role: 'subscriber', useFileRoles: true }).roles).toEqual(['editor', 'author']);
	});
});

describe('generated passwords', () => {
	it('is long and different every time', () => {
		const first = generatePassword();

		expect(first).toHaveLength(20);
		expect(first).not.toBe(generatePassword());
	});
});

describe('export', () => {
	it('writes first and last name from the top-level fields core returns', () => {
		expect(exportRow(people[0])).toMatchObject({ username: 'maria', first_name: 'Maria', last_name: 'Silva', roles: ['administrator'] });
	});
});

describe('filters in the address', () => {
	const defaults = { role: 'all', page: 1 };

	it('reads numbers back as numbers and falls back on the defaults', () => {
		expect(readFilters(defaults, { role: 'editor', page: '3' })).toEqual({ role: 'editor', page: 3 });
		expect(readFilters(defaults, { page: 'x' })).toEqual(defaults);
	});

	it('leaves the defaults out of the address', () => {
		expect(filtersToQuery(defaults, { role: 'all', page: 2 })).toEqual({ page: '2' });
	});
});

describe('users screen', () => {
	it('shows the users with their roles by name', async () => {
		stubFetch(respond);

		const { wrapper } = await mountForTest(UsersApp, routes);
		const text = wrapper.text();

		expect(text).toContain('Maria');
		expect(text).toContain('Administrador');
		expect(text).toContain('Cliente');
	});

	it('narrows the list to one role on the server', async () => {
		const sent = stubFetch(respond);
		const { wrapper, router } = await mountForTest(UsersApp, routes);

		wrapper.findAllComponents(Select)[0].vm.$emit('update:modelValue', 'customer');
		await settle();

		expect(router.currentRoute.value.query.role).toBe('customer');
		expect(sent.some((request) => request.url.includes('roles=customer'))).toBe(true);
	});

	it('asks who inherits the content before deleting anyone', async () => {
		const sent = stubFetch(respond);

		await mountForTest(UsersApp, routes);

		const pick = document.querySelector<HTMLInputElement>('table input[type="checkbox"]')!;

		pick.click();
		await nextTick();
		button('Delete').click();
		await settle();

		expect(document.body.textContent).toContain('Give their content to someone else');
		expect(sent.filter((request) => request.method === 'DELETE')).toHaveLength(0);

		const dialog = document.querySelector('dialog[open]')!;

		button('Delete', dialog).click();
		await settle();

		const deletes = sent.filter((request) => request.method === 'DELETE');

		expect(deletes).toHaveLength(1);
		expect(deletes[0].url).toContain('users/1?force=true&reassign=1');
	});
});

describe('security', () => {
	it('counts the open sessions and ends them after asking', async () => {
		const sent = stubFetch(respond);

		await mountForTest(UsersApp, routes, '/user/2');

		expect(document.querySelector('[data-fd-sessions]')?.textContent).toContain('2 devices signed in');

		button('Sign out everywhere').click();
		await settle();

		expect(sent.some((request) => request.method === 'DELETE')).toBe(false);

		useConfirmStore().answer(true);
		await settle();

		expect(sent.some((request) => request.method === 'DELETE' && request.url.includes('users/2/sessions'))).toBe(true);
	});
});
