// @vitest-environment happy-dom
import '@/core/globals';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { button, mountForTest, printBootPage, settle, stubFetch } from '@/modules/users/testing';
import type { LicenceStatus } from './api';
import LicenceKey from './custom/LicenceKey.vue';
import type { SettingDefinition } from './schema';

/**
 * The licence field of the settings, over the `license/*` routes MDS answers (`Rest\LicenseManager`).
 */

const state = (overrides: Partial<LicenceStatus> = {}): LicenceStatus => ({
	available: true,
	active: false,
	status: 'unknown',
	license_key: '',
	previous_key: '',
	plan: '',
	expires_at: null,
	renew_url: '',
	updates_allowed: false,
	message: '',
	checked_at: 0,
	...overrides,
});

const Field = defineComponent(() => () => h(LicenceKey, { setting: { key: 'license_key' } as unknown as SettingDefinition, settings: {} }));
const routes = [{ path: '/', component: Field }];
const text = () => document.body.textContent ?? '';

beforeEach(() => printBootPage());

afterEach(() => {
	vi.unstubAllGlobals();
	document.body.innerHTML = '';
});

describe('licence field', () => {
	it('shows an active licence by its plan and end date, never by its whole key', async () => {
		stubFetch(() => state({ active: true, status: 'active', license_key: '••••••••AB12', plan: 'Pro', expires_at: '2027-12-31T00:00:00Z', updates_allowed: true }));
		await mountForTest(Field, routes);

		expect(text()).toContain('Active');
		expect(text()).toContain('••••••••AB12');
		expect(text()).toContain('Pro');
		expect(text()).toMatch(/2027/);
		expect(button('Check now')).toBeTruthy();
		expect(button('Deactivate')).toBeTruthy();
	});

	it('sends the key typed to be activated, and draws the state that comes back', async () => {
		// Like the server: once activated, the status says so too.
		let current = state();
		const sent = stubFetch(({ method }) => {
			if (method === 'POST') {
				current = state({ active: true, status: 'active', license_key: '••••••••9F00' });
			}

			return current;
		});

		await mountForTest(Field, routes);

		const input = document.querySelector<HTMLInputElement>('input[aria-label="Licence key"]')!;

		input.value = ' MM-KEY-9F00 ';
		input.dispatchEvent(new Event('input'));
		await settle();
		button('Activate').click();
		await settle();

		const post = sent.find((request) => request.method === 'POST');

		expect(post?.url).toMatch(/license\/activate/);
		expect(post?.body).toEqual({ license_key: 'MM-KEY-9F00' });
		expect(text()).toContain('••••••••9F00');
	});

	it('offers the key of the previous licence server, to be activated by the person', async () => {
		const sent = stubFetch(() => state({ previous_key: 'OLD-KEY-1234' }));

		await mountForTest(Field, routes);

		expect(document.querySelector<HTMLInputElement>('input[aria-label="Licence key"]')?.value).toBe('OLD-KEY-1234');
		expect(text()).toContain('previous licence server');
		expect(sent.filter((request) => request.method === 'POST')).toHaveLength(0);
	});

	it('says why a stored key does not count, with the way to renew it', async () => {
		stubFetch(() => state({ status: 'expired', license_key: '••••••••AB12', renew_url: 'https://meumouse.com/renew' }));
		await mountForTest(Field, routes);

		expect(text()).toContain('This licence has expired.');
		expect(document.querySelector('a[href="https://meumouse.com/renew"]')).not.toBeNull();
	});

	it('says when licence checks cannot run on this site', async () => {
		stubFetch(() => ({ ...state({ available: false, message: 'Licence checks are not available on this site.' }) }));
		await mountForTest(Field, routes);

		expect(text()).toContain('Licence checks are not available on this site.');
		expect(document.querySelector('input[aria-label="Licence key"]')).toBeNull();
	});
});
