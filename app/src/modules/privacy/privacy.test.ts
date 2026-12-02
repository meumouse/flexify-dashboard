import { afterEach, describe, expect, it, vi } from 'vitest';
import { button, stubFetch, typeInto } from '@/modules/users/testing';
import { cleanScreen, mountScreen, printBoot } from '@/../tests/screen';
import PrivacyApp from './PrivacyApp.vue';
import { PRIVACY_BOOT_ID, type PrivacyRequest, type PrivacyScreen } from './screen';

const screen = (extra: Partial<PrivacyScreen> = {}): PrivacyScreen => ({
	type: 'export',
	tabs: [
		{ id: 'export', url: 'https://site.test/wp-admin/export-personal-data.php' },
		{ id: 'erase', url: 'https://site.test/wp-admin/erase-personal-data.php' },
	],
	statuses: [
		{ value: 'pending', label: 'Pending' },
		{ value: 'confirmed', label: 'Confirmed' },
		{ value: 'failed', label: 'Failed' },
		{ value: 'completed', label: 'Completed' },
	],
	steps: 2,
	ajax_url: 'https://site.test/wp-admin/admin-ajax.php',
	can_run: true,
	...extra,
});

const request = (id: number, status: string): PrivacyRequest => ({ id, email: `person${id}@site.test`, status, requested: '2026-12-01T10:00:00', confirmed: '', completed: '', nonce: `nonce-${id}` });

const blank = [{ path: '/', component: { template: '<i />' } }];
const print = (data: PrivacyScreen) => printBoot(`<script type="application/json" id="${PRIVACY_BOOT_ID}">${JSON.stringify(data)}</script>`);
const row = (email: string) => [...document.querySelectorAll('tbody tr')].find((element) => element.textContent?.includes(email))!;

afterEach(() => {
	vi.unstubAllGlobals();
	cleanScreen();
});

describe('personal data requests', () => {
	it('lists the requests of its kind, with the next step of each', async () => {
		const sent = stubFetch(() => [request(1, 'pending'), request(2, 'confirmed')]);

		print(screen());
		await mountScreen(PrivacyApp, blank);
		await vi.waitFor(() => expect(document.querySelectorAll('tbody tr')).toHaveLength(2));

		expect(sent[0]!.url).toContain('flexify-dashboard/v1/privacy/requests/export');
		expect(row('person1@').textContent).toContain('Waiting for confirmation');
		expect([...row('person2@').querySelectorAll('button')].some((element) => element.textContent?.trim() === 'Download personal data')).toBe(true);
	});

	it('opens a request and says under the field what was refused', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) =>
				init?.method === 'POST'
					? new Response(JSON.stringify({ code: 'x', message: 'Invalid.', data: { status: 422, fields: { identifier: 'No one has this e-mail address or username.' } } }), { status: 422, headers: { 'Content-Type': 'application/json' } })
					: new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json', 'X-WP-Total': '0', 'X-WP-TotalPages': '1' } }),
			),
		);

		print(screen());
		await mountScreen(PrivacyApp, blank);

		typeInto(document.querySelector<HTMLInputElement>('[data-testid="privacy-add"] input')!, 'nobody');
		await vi.waitFor(() => expect(button('Add request').disabled).toBe(false));
		document.querySelector<HTMLFormElement>('[data-testid="privacy-add"] form')!.requestSubmit();

		await vi.waitFor(() => expect(document.querySelector('[data-testid="privacy-add"]')?.textContent).toContain('No one has this e-mail address or username.'));
	});

	it('does not offer to run the job to who may not', async () => {
		stubFetch(() => [request(2, 'confirmed')]);
		print(screen({ type: 'erase', can_run: false }));
		await mountScreen(PrivacyApp, blank);
		await vi.waitFor(() => expect(document.querySelectorAll('tbody tr')).toHaveLength(1));

		expect([...row('person2@').querySelectorAll('button')].some((element) => element.textContent?.trim() === 'Erase personal data')).toBe(false);
	});
});
