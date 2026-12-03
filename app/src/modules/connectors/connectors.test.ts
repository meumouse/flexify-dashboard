import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubFetch, typeInto, type SentRequest } from '@/modules/users/testing';
import type { Connector, ConnectorsAnswer } from '@/shared/wp/connectors';
import { cleanScreen, mountScreen, printBoot } from '@/../tests/screen';
import ConnectorsApp from './ConnectorsApp.vue';

const connector = (extra: Partial<Connector> = {}): Connector => ({
	id: 'openai',
	name: 'OpenAI',
	description: 'Text and image generation.',
	logo_url: '',
	type: 'ai_provider',
	method: 'api_key',
	setting: 'connectors_ai_openai_api_key',
	credentials_url: 'https://platform.openai.com/api-keys',
	source: 'none',
	connected: false,
	hint: '',
	plugin: { file: 'ai-provider-for-openai/plugin.php', slug: 'ai-provider-for-openai', installed: true, active: true },
	...extra,
});

const answer = (extra: Partial<ConnectorsAnswer> = {}): ConnectorsAnswer => ({
	connectors: [connector()],
	file_mods: true,
	can: { install: true, activate: true },
	ai_plugin: { installed: true, active: true, url: 'https://site.test/wp-admin/options-general.php?page=ai-wp-admin' },
	directory_url: 'https://site.test/wp-admin/plugin-install.php?s=connector&tab=search&type=tag',
	...extra,
});

const blank = [{ path: '/', component: { template: '<i />' } }];
const card = (id: string) => document.querySelector<HTMLElement>(`[data-connector="${id}"]`)!;
/** A button of a card by the text people see; its accessible name goes on to say which connector. */
const button = (name: string, root: ParentNode): HTMLButtonElement => {
	const found = [...root.querySelectorAll('button')].find((element) => element.textContent?.trim().startsWith(name));

	if (!found) {
		throw new Error(`No button "${name}"`);
	}

	return found;
};
const posts = (sent: SentRequest[]) => sent.filter((request) => request.method === 'POST');

/** Mount the screen on what the page printed; later reads get `next()`. */
async function show(printed: ConnectorsAnswer, respond: (request: SentRequest) => unknown): Promise<SentRequest[]> {
	const sent = stubFetch(respond);

	printBoot(`<script type="application/json" id="fd-connectors-page-data">${JSON.stringify(printed)}</script>`);
	await mountScreen(ConnectorsApp, blank);
	await vi.waitFor(() => expect(document.querySelector('[data-connector]')).not.toBeNull());

	return sent;
}

afterEach(() => {
	vi.unstubAllGlobals();
	cleanScreen();
});

describe('connectors screen', () => {
	it('stores a key through wp/v2/settings and reads the connectors again', async () => {
		let stored = false;

		const sent = await show(answer(), (request) => {
			if (request.method === 'POST') {
				stored = true;

				return { connectors_ai_openai_api_key: '••••••••••••1234' };
			}

			return stored ? answer({ connectors: [connector({ source: 'database', connected: true, hint: '••••••••••••1234' })] }) : answer();
		});

		expect(card('openai').dataset.step).toBe('connect');
		// Closed until asked for.
		expect(card('openai').querySelector('form')).toBeNull();

		button('Set up', card('openai')).click();
		await vi.waitFor(() => expect(card('openai').querySelector('form')).not.toBeNull());

		typeInto(card('openai').querySelector('input')!, ' sk-test-1234 ');
		await vi.waitFor(() => expect(button('Connect', card('openai')).disabled).toBe(false));
		button('Connect', card('openai')).click();

		await vi.waitFor(() => expect(card('openai').dataset.step).toBe('connected'));

		expect(posts(sent)).toHaveLength(1);
		expect(posts(sent)[0]!.url).toContain('wp/v2/settings');
		expect(posts(sent)[0]!.body).toEqual({ connectors_ai_openai_api_key: 'sk-test-1234' });
		expect(card('openai').querySelector('[data-testid="connector-hint"]')?.textContent).toBe('••••••••••••1234');
		// The key that was typed is nowhere on the page.
		expect(document.body.innerHTML).not.toContain('sk-test-1234');
	});

	it('says under the field when the provider refused the key, which WordPress answers with 200', async () => {
		await show(answer(), (request) => (request.method === 'POST' ? { connectors_ai_openai_api_key: '' } : answer()));

		button('Set up', card('openai')).click();
		await vi.waitFor(() => expect(card('openai').querySelector('form')).not.toBeNull());
		typeInto(card('openai').querySelector('input')!, 'wrong');
		await vi.waitFor(() => expect(button('Connect', card('openai')).disabled).toBe(false));
		button('Connect', card('openai')).click();

		await vi.waitFor(() => expect(card('openai').textContent).toContain('did not accept these credentials'));
		expect(card('openai').dataset.step).toBe('connect');
	});

	it('installs and activates the plugin of a provider, then opens its credentials', async () => {
		const missing = connector({ plugin: { file: 'ai-provider-for-openai/plugin.php', slug: 'ai-provider-for-openai', installed: false, active: false } });
		let activated = false;

		const sent = await show(answer({ connectors: [missing] }), (request) => {
			if (request.url.includes('plugin/activate/')) {
				activated = true;
			}

			return request.method === 'POST' ? { success: true } : answer({ connectors: [activated ? connector() : missing] });
		});

		expect(card('openai').dataset.step).toBe('install');
		button('Install', card('openai')).click();

		await vi.waitFor(() => expect(card('openai').dataset.step).toBe('connect'));

		expect(posts(sent).map((request) => request.url.split('flexify-dashboard/v1/')[1])).toEqual(['plugin/install-repo/ai-provider-for-openai', 'plugin/activate/ai-provider-for-openai']);
		await vi.waitFor(() => expect(card('openai').querySelector('form')).not.toBeNull());
	});

	it('draws the logo the plugin registered, the one WordPress has for its own providers, or a plug', async () => {
		const printed = answer({
			connectors: [connector(), connector({ id: 'mistral', name: 'Mistral', logo_url: 'https://site.test/wp-content/plugins/mistral/logo.svg' }), connector({ id: 'acme', name: 'Acme', type: 'crm' })],
		});

		await show(printed, () => printed);

		const logo = (id: string) => card(id).querySelector<HTMLElement>('[data-testid="connector-logo"]')!;

		expect(logo('openai').dataset.logo).toBe('openai');
		expect(logo('openai').querySelector('svg path')).not.toBeNull();
		expect(logo('mistral').dataset.logo).toBe('registered');
		expect(logo('mistral').querySelector('img')?.getAttribute('src')).toBe('https://site.test/wp-content/plugins/mistral/logo.svg');
		expect(logo('acme').dataset.logo).toBe('default');
		// Decorative: the name is beside it.
		expect(logo('openai').getAttribute('aria-hidden')).toBe('true');
	});

	it('offers no write where the credentials are set on the server', async () => {
		await show(answer({ connectors: [connector({ source: 'constant', connected: true })] }), () => answer({ connectors: [connector({ source: 'constant', connected: true })] }));

		expect(card('openai').dataset.step).toBe('external');
		expect(card('openai').textContent).toContain('wp-config.php');
		expect(card('openai').querySelector('button')).toBeNull();
	});

	it('names the plugins to ask for when installing is not the user’s to do', async () => {
		const printed = answer({
			can: { install: false, activate: false },
			ai_plugin: { installed: false, active: false, url: '' },
			directory_url: '',
			connectors: [connector({ plugin: { file: 'ai-provider-for-openai/plugin.php', slug: 'ai-provider-for-openai', installed: false, active: false } })],
		});

		await show(printed, () => printed);

		expect(document.querySelector('[data-testid="connectors-ask"]')?.textContent).toContain('ai, ai-provider-for-openai');
		expect(card('openai').dataset.step).toBe('unavailable');
		expect([...document.querySelectorAll('button')].some((element) => /Install|Activate/.test(element.textContent ?? ''))).toBe(false);
	});
});
