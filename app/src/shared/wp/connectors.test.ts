import { describe, expect, it } from 'vitest';
import { canSubmit, connectorStep, humanizeType, NO_CONNECTORS, pluginsToAskFor, settingsBody, wasKept, type Connector, type ConnectorsAnswer } from './connectors';

const connector = (extra: Partial<Connector> = {}): Connector => ({
	id: 'openai',
	name: 'OpenAI',
	description: '',
	logo_url: '',
	type: 'ai_provider',
	method: 'api_key',
	setting: 'connectors_ai_openai_api_key',
	credentials_url: '',
	source: 'none',
	connected: false,
	hint: '',
	plugin: { file: 'ai-provider-for-openai/plugin.php', slug: 'ai-provider-for-openai', installed: true, active: true },
	...extra,
});

const all = { install: true, activate: true };
const typed = (key = '', username = '', password = '') => ({ key, username, password });

describe('connector rules', () => {
	it('puts the plugin before the credentials', () => {
		const missing = connector({ plugin: { file: 'p/p.php', slug: 'p', installed: false, active: false } });
		const inactive = connector({ plugin: { file: 'p/p.php', slug: 'p', installed: true, active: false } });

		expect(connectorStep(missing, all)).toBe('install');
		expect(connectorStep(missing, { install: false, activate: true })).toBe('unavailable');
		expect(connectorStep(inactive, all)).toBe('activate');
		expect(connectorStep(inactive, { install: true, activate: false })).toBe('unavailable');
	});

	it('tells stored credentials from the ones set on the server', () => {
		expect(connectorStep(connector(), all)).toBe('connect');
		expect(connectorStep(connector({ source: 'database', connected: true }), all)).toBe('connected');
		// A stored key the provider no longer accepts asks for another.
		expect(connectorStep(connector({ source: 'database', connected: false }), all)).toBe('connect');
		expect(connectorStep(connector({ source: 'constant', connected: true }), all)).toBe('external');
		expect(connectorStep(connector({ source: 'env', connected: false }), all)).toBe('external');
		expect(connectorStep(connector({ method: 'none', setting: '', plugin: null }), all)).toBe('ready');
	});

	it('builds the settings body of each method, trimmed, and an empty one to disconnect', () => {
		const password = connector({ method: 'application_password', setting: 'site_credentials' });

		expect(settingsBody(connector(), typed(' sk-1 '))).toEqual({ connectors_ai_openai_api_key: 'sk-1' });
		expect(settingsBody(connector(), null)).toEqual({ connectors_ai_openai_api_key: '' });
		expect(settingsBody(password, typed('', ' maria ', ' abcd efgh '))).toEqual({ site_credentials: { username: 'maria', password: 'abcd efgh' } });
		expect(settingsBody(password, null)).toEqual({ site_credentials: { username: '', password: '' } });
	});

	it('asks for both halves of an application password', () => {
		const password = connector({ method: 'application_password' });

		expect(canSubmit(connector(), typed('  '))).toBe(false);
		expect(canSubmit(connector(), typed('sk-1'))).toBe(true);
		expect(canSubmit(password, typed('', 'maria', ''))).toBe(false);
		expect(canSubmit(password, typed('', 'maria', 'abcd'))).toBe(true);
	});

	it('reads a refused key in an answer that says 200', () => {
		const password = connector({ method: 'application_password', setting: 'site_credentials' });

		expect(wasKept(connector(), { connectors_ai_openai_api_key: '••••••••••••1234' })).toBe(true);
		expect(wasKept(connector(), { connectors_ai_openai_api_key: '' })).toBe(false);
		expect(wasKept(connector(), {})).toBe(false);
		expect(wasKept(connector(), null)).toBe(false);
		expect(wasKept(password, { site_credentials: { username: 'maria', password: '••••' } })).toBe(true);
		expect(wasKept(password, { site_credentials: { username: '', password: '' } })).toBe(false);
	});

	it('lists the plugins to ask an administrator for, only for who cannot install', () => {
		const answer: ConnectorsAnswer = {
			...NO_CONNECTORS,
			connectors: [
				connector({ plugin: { file: 'ai-provider-for-openai/plugin.php', slug: 'ai-provider-for-openai', installed: false, active: false } }),
				connector({ id: 'akismet', type: 'spam_filtering', plugin: { file: 'akismet/akismet.php', slug: 'akismet', installed: false, active: false } }),
				connector({ id: 'google' }),
			],
		};

		expect(pluginsToAskFor(answer)).toEqual(['ai', 'ai-provider-for-openai']);
		expect(pluginsToAskFor({ ...answer, ai_plugin: { installed: true, active: false, url: '' } })).toEqual(['ai-provider-for-openai']);
		expect(pluginsToAskFor({ ...answer, can: all })).toEqual([]);
		expect(pluginsToAskFor(NO_CONNECTORS)).toEqual([]);
	});

	it('makes an unnamed type readable', () => {
		expect(humanizeType('image_cdn')).toBe('Image cdn');
		expect(humanizeType('')).toBe('');
	});
});
