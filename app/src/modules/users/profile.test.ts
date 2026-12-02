import { afterEach, describe, expect, it, vi } from 'vitest';
import { button, stubFetch, typeInto } from '@/modules/users/testing';
import { cleanScreen, mountScreen, printBoot } from '@/../tests/screen';
import UserAppPasswords from './UserAppPasswords.vue';
import UserProfileForm from './UserProfileForm.vue';
import type { User } from './api';
import { profileRoutes, routes } from './routes';
import { USERS_BOOT_ID, type UsersScreen } from './screen';

const user: User = { id: 7, name: 'Maria', slug: 'maria', email: 'maria@site.test', url: '', description: '', link: '', roles: ['subscriber'], registered_date: '2026-01-01T10:00:00', locale: '' };

const screen = (extra: Partial<UsersScreen> = {}): UsersScreen => ({
	profile: true,
	me: 7,
	locales: [
		{ value: '', label: 'Site default' },
		{ value: 'en_US', label: 'English (United States)' },
		{ value: 'pt_BR', label: 'Português do Brasil' },
	],
	app_passwords: true,
	plugin_fields: false,
	...extra,
});

const print = (data: UsersScreen) => printBoot(`<script type="application/json" id="${USERS_BOOT_ID}">${JSON.stringify(data)}</script>`);
const blank = [{ path: '/', component: { template: '<i />' } }];

afterEach(() => {
	vi.unstubAllGlobals();
	cleanScreen();
});

describe('profile routes', () => {
	it('lead anywhere to the current user, with no list', () => {
		const list = profileRoutes(7);

		expect(list.some((route) => route.path === '/')).toBe(false);
		expect(list.at(-1)).toMatchObject({ redirect: '/user/7' });
		expect(routes.some((route) => route.name === 'new')).toBe(true);
	});
});

describe('own profile form', () => {
	it('offers the language and leaves the roles out of the form and of the save', async () => {
		const sent = stubFetch(() => user);

		print(screen());
		await mountScreen(UserProfileForm, blank, { props: { user, self: true } });

		expect(document.body.textContent).toContain('Language');
		expect(document.body.textContent).not.toContain('Roles');

		typeInto(document.querySelector<HTMLInputElement>('#fd-user-profile input')!, 'Maria');
		await vi.waitFor(() => expect(button('Save changes').disabled).toBe(false));
		document.querySelector<HTMLFormElement>('#fd-user-profile')!.requestSubmit();

		await vi.waitFor(() => expect(sent.some((request) => request.method === 'POST')).toBe(true));

		const body = sent.find((request) => request.method === 'POST')!.body as Record<string, unknown>;

		expect(body).toMatchObject({ first_name: 'Maria', locale: '' });
		expect('roles' in body).toBe(false);
	});
});

describe('application passwords', () => {
	it('shows a new password once, and lists it without the password', async () => {
		const stored = [{ uuid: 'a-1', name: 'Phone app', created: '2026-12-01T10:00:00', last_used: null, last_ip: null }];
		const sent = stubFetch(({ method }) => (method === 'POST' ? { ...stored[0], password: 'abcd EFGH ijkl MNOP' } : stored));

		print(screen());
		await mountScreen(UserAppPasswords, blank, { props: { user } });
		await vi.waitFor(() => expect(document.body.textContent).toContain('Phone app'));

		expect(sent[0]!.url).toContain('wp/v2/users/7/application-passwords');
		expect(document.querySelector('[data-testid="app-password-created"]')).toBeNull();

		typeInto(document.querySelector<HTMLInputElement>('[data-testid="app-passwords"] form input')!, 'Phone app');
		await vi.waitFor(() => expect(button('Create').disabled).toBe(false));
		document.querySelector<HTMLFormElement>('[data-testid="app-passwords"] form')!.requestSubmit();

		await vi.waitFor(() => expect(document.querySelector('[data-testid="app-password-created"]')?.textContent).toContain('abcd EFGH ijkl MNOP'));
		expect(sent.find((request) => request.method === 'POST')!.body).toEqual({ name: 'Phone app' });
	});
});
