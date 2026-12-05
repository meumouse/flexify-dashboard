import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { useConfirmStore } from '@/composables/useConfirm';
import Select from '@/ui/Select.vue';
import UsersApp from './UsersApp.vue';
import type { User } from './api';
import UserAddressCard from './UserAddressCard.vue';
import type { UserAddress } from './addressesApi';
import type { ProfileField, UserFields } from './profileFields';
import { routes } from './routes';
import { button, mountForTest, printBootPage, settle, stubFetch, typeInto } from './testing';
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

const cpf: ProfileField = { key: 'cpf', label: 'CPF', type: 'text', required: true, hint: '', placeholder: '', options: [], customer: true };

/** What `users/{id}/fields` answers: the site's fields with a value, and two of three checks done. */
const userFields = (): UserFields => ({
	fields: definitions.map((field) => ({ ...field, value: field.type === 'toggle' ? false : '' })),
	completion: {
		percent: 67,
		checks: [
			{ id: 'name', label: 'Name', done: true },
			{ id: 'phone', label: 'Phone', done: false },
			{ id: 'billing', label: 'Billing address', done: true },
		],
	},
});

/** The fields the site defines; a test that saves them sees the list it sent. */
let definitions: ProfileField[] = [];

/** A billing address as the store answers it; in Brazil, with a field an extension added. */
const billing = (country = 'BR'): UserAddress => ({
	type: 'billing',
	country,
	fields: [
		{
			key: 'billing_country',
			label: 'Country',
			type: 'select',
			required: true,
			placeholder: '',
			width: 'full',
			options: [
				{ value: 'BR', label: 'Brazil' },
				{ value: 'PT', label: 'Portugal' },
			],
			value: country,
			reload: true,
		},
		{ key: 'billing_city', label: 'City', type: 'text', required: true, placeholder: '', width: 'full', options: [], value: 'Recife', reload: false },
		...(country === 'BR' ? [{ key: 'billing_cpf', label: 'CPF', type: 'text', required: false, placeholder: '', width: 'half' as const, options: [], value: '', reload: false }] : []),
	],
});

/** The REST API of the users screen, answered from the lists above. */
const respond = ({ url, method, body }: { url: string; method: string; body?: unknown }) => {
	if (url.includes('user-roles')) {
		return roles;
	}

	if (url.includes('user-fields')) {
		if (method === 'PUT') {
			definitions = (body as { fields: ProfileField[] }).fields;
		}

		return { fields: definitions };
	}

	if (url.includes('/addresses')) {
		return url.includes('/addresses/') ? billing(url.match(/country=(\w+)/)?.[1]) : [billing()];
	}

	if (url.includes('/fields')) {
		return userFields();
	}

	if (url.includes('/sessions')) {
		return method === 'DELETE' ? { count: 0, last_login: null } : { count: 2, last_login: '2026-10-07T12:00:00Z' };
	}

	const single = url.match(/users\/(\d+)\?/);

	return single ? people.find((person) => person.id === Number(single[1])) : people;
};

beforeEach(() => {
	definitions = [];
	printBootPage();
});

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

describe('profile fields', () => {
	it('shows how complete a profile is, and what it lacks', async () => {
		stubFetch(respond);

		await mountForTest(UsersApp, routes, '/user/2');

		const ring = document.querySelector('[data-testid="profile-completion"]')!;

		expect(ring.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('67');
		expect(ring.textContent).toContain('Profile incomplete');
		expect(ring.textContent).toContain('Missing: Phone');
		// With no fields yet, whoever manages the site is shown where to add them.
		const card = document.querySelector('[data-testid="user-custom-fields"]')!;

		expect(card.textContent).toContain('No profile fields yet');
		expect(card.querySelector('a')?.getAttribute('href')).toBe('/fields');
		expect(card.querySelector('form')).toBeNull();
	});

	it('saves the fields of the site as the route takes them, by key', async () => {
		definitions = [cpf, { ...cpf, key: 'vip', label: 'VIP', type: 'toggle', required: false }];

		const sent = stubFetch(respond);

		await mountForTest(UsersApp, routes, '/user/2');

		const card = document.querySelector('[data-testid="user-custom-fields"]')!;

		// The values are read in the card: a switch that is off says so.
		expect(card.querySelector('dl')?.textContent).toContain('CPF');
		expect(card.querySelector('dl')?.textContent).toContain('No');
		expect(card.querySelector('form')).toBeNull();

		button('Edit', card).click();
		await settle();

		typeInto(card.querySelector<HTMLInputElement>('form input')!, '123.456.789-00');
		await nextTick();
		card.querySelector<HTMLFormElement>('form')!.requestSubmit();
		await settle();

		const saved = sent.find((request) => request.method === 'POST' && request.url.includes('users/2/fields'))!;

		expect(saved.body).toEqual({ cpf: '123.456.789-00', vip: false });
	});

	it('edits an address with the fields of its country, the ones extensions add included', async () => {
		const sent = stubFetch(respond);

		printBootPage(`active-plugins='[{"path":"woocommerce/woocommerce.php","slug":"woocommerce"}]' current-user='{"ID":1}' user-allcaps='{"manage_woocommerce":true,"list_users":true}'`);

		const { wrapper } = await mountForTest(UsersApp, routes, '/user/2');
		const card = document.querySelector('[data-testid="user-address-billing"]')!;

		expect(card.querySelector('dl')?.textContent).toContain('Brazil');
		expect(card.querySelector('dl')?.textContent).toContain('CPF');

		button('Edit', card).click();
		await settle();

		const form = card.querySelector<HTMLFormElement>('form')!;

		expect(form.textContent).toContain('CPF');

		// Another country has other fields: Portugal has no CPF, and the city on file stays.
		wrapper.findComponent(UserAddressCard).findComponent(Select).vm.$emit('update:modelValue', 'PT');
		await settle();

		expect(sent.some((request) => request.url.includes('users/2/addresses/billing?country=PT'))).toBe(true);
		expect(form.textContent).not.toContain('CPF');

		form.requestSubmit();
		await settle();

		const saved = sent.find((request) => request.method === 'POST' && request.url.includes('users/2/addresses/billing'))!;

		expect(saved.body).toEqual({ billing_country: 'PT', billing_city: 'Recife' });
	});

	it('leaves the addresses out where there is no store', async () => {
		const sent = stubFetch(respond);

		await mountForTest(UsersApp, routes, '/user/2');

		expect(document.querySelector('[data-testid="user-addresses"]')).toBeNull();
		expect(sent.some((request) => request.url.includes('/addresses'))).toBe(false);
	});

	it('adds a field with a key made from its label', async () => {
		const sent = stubFetch(respond);

		await mountForTest(UsersApp, routes, '/fields');

		expect(document.body.textContent).toContain('No profile fields yet');

		button('Add field').click();
		await settle();

		const dialog = document.querySelector('dialog[open]')!;

		typeInto(dialog.querySelector<HTMLInputElement>('input')!, 'Data de nascimento');
		await nextTick();
		dialog.querySelector<HTMLFormElement>('form')!.requestSubmit();
		await settle();

		const saved = sent.find((request) => request.method === 'PUT')!;

		expect(saved.body).toEqual({ fields: [{ key: 'data_de_nascimento', label: 'Data de nascimento', type: 'text', required: false, hint: '', placeholder: '', options: [], customer: true }] });
		expect(document.querySelector('[data-testid="profile-fields"]')?.textContent).toContain('data_de_nascimento');
	});
});
