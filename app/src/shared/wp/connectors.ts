/**
 * Connectors (Settings → Connectors, WordPress 7.0): the external services plugins registered — the
 * AI providers among them — and what stands between each one and being usable.
 *
 * No framework and no DOM here: the types of the `connectors` route and the rules over them.
 */

/** The plugin that provides a connector. */
export interface ConnectorPlugin {
	/** Main file, relative to the plugins folder: `ai-provider-for-openai/plugin.php`. */
	file: string;
	/** Its slug in the WordPress.org directory. */
	slug: string;
	installed: boolean;
	active: boolean;
}

/** A connector, as `Rest\Connectors::prepare_connector()` answers it. */
export interface Connector {
	id: string;
	name: string;
	description: string;
	/** Address of the logo, or ''. */
	logo_url: string;
	/** `ai_provider`, `spam_filtering`, or whatever a plugin registered. */
	type: string;
	method: 'api_key' | 'application_password' | 'none';
	/** Name of the setting the credentials are saved under (`wp/v2/settings`), or ''. */
	setting: string;
	/** Where the credentials are obtained, or ''. */
	credentials_url: string;
	/** Where the credentials in use come from. Outside the database they cannot be changed here. */
	source: 'env' | 'constant' | 'database' | 'none';
	connected: boolean;
	/** What identifies the stored credentials: the end of the key, or the user name. Never a secret. */
	hint: string;
	plugin: ConnectorPlugin | null;
}

/** The answer of the `connectors` route. */
export interface ConnectorsAnswer {
	connectors: Connector[];
	/** Whether the site lets plugins be installed from the admin. */
	file_mods: boolean;
	can: { install: boolean; activate: boolean };
	/** The plugin that turns AI providers into features; `url` is its settings, when active. */
	ai_plugin: { installed: boolean; active: boolean; url: string };
	/** Where more connectors are looked for, or '' when this user may not install plugins. */
	directory_url: string;
}

/** What was typed to connect. */
export interface Credentials {
	key: string;
	username: string;
	password: string;
}

/**
 * Where a connector stands, in the order things have to happen:
 *
 * - `install`, `activate`: its plugin is the next step, and this user may take it;
 * - `unavailable`: its plugin is the next step, and this user may not;
 * - `ready`: it asks for no credentials;
 * - `external`: the credentials are set on the server, outside the database;
 * - `connected`: the stored credentials work;
 * - `connect`: credentials are what is missing.
 */
export type ConnectorStep = 'install' | 'activate' | 'unavailable' | 'ready' | 'external' | 'connected' | 'connect';

/** An answer without connectors, for a screen that has not heard from the server. */
export const NO_CONNECTORS: ConnectorsAnswer = { connectors: [], file_mods: true, can: { install: false, activate: false }, ai_plugin: { installed: false, active: false, url: '' }, directory_url: '' };

/**
 * The step a connector is at.
 *
 * @param connector The connector.
 * @param can What the user may do about plugins.
 */
export function connectorStep(connector: Connector, can: ConnectorsAnswer['can']): ConnectorStep {
	if (connector.plugin && !connector.plugin.installed) {
		return can.install ? 'install' : 'unavailable';
	}

	if (connector.plugin && !connector.plugin.active) {
		return can.activate ? 'activate' : 'unavailable';
	}

	if (connector.method === 'none' || !connector.setting) {
		return 'ready';
	}

	if (connector.source === 'env' || connector.source === 'constant') {
		return 'external';
	}

	return connector.connected ? 'connected' : 'connect';
}

/** Whether a connector is an AI provider. */
export function isAiProvider(connector: Connector): boolean {
	return connector.type === 'ai_provider';
}

/**
 * Whether anything could be sent with what was typed: a key, or a user name and its password.
 *
 * @param connector The connector.
 * @param typed What was typed.
 */
export function canSubmit(connector: Connector, typed: Credentials): boolean {
	return connector.method === 'application_password' ? typed.username.trim() !== '' && typed.password.trim() !== '' : typed.key.trim() !== '';
}

/**
 * The body `wp/v2/settings` takes to store a connector's credentials.
 *
 * @param connector The connector.
 * @param typed What was typed; `null` clears what is stored.
 */
export function settingsBody(connector: Connector, typed: Credentials | null): Record<string, unknown> {
	if (connector.method === 'application_password') {
		return { [connector.setting]: { username: typed?.username.trim() ?? '', password: typed?.password.trim() ?? '' } };
	}

	return { [connector.setting]: typed?.key.trim() ?? '' };
}

/**
 * Whether WordPress kept the credentials it was sent.
 *
 * `wp/v2/settings` answers 200 either way: a key an AI provider refused is put back to empty, and
 * the empty value in the answer is the only sign of it.
 *
 * @param connector The connector.
 * @param answer The answer of `wp/v2/settings`.
 */
export function wasKept(connector: Connector, answer: unknown): boolean {
	const value = (answer as Record<string, unknown> | null)?.[connector.setting];

	if (connector.method === 'application_password') {
		const stored = value as { username?: unknown; password?: unknown } | null | undefined;

		return typeof stored?.username === 'string' && stored.username !== '' && typeof stored.password === 'string' && stored.password !== '';
	}

	return typeof value === 'string' && value !== '';
}

/**
 * The plugins this user would have to ask someone to install: the AI plugin and the providers'
 * plugins that are not on the site, when installing is not theirs to do. Empty when it is.
 *
 * @param answer The connectors.
 * @returns Directory slugs, without repeats.
 */
export function pluginsToAskFor(answer: ConnectorsAnswer): string[] {
	if (answer.can.install) {
		return [];
	}

	const providers = answer.connectors.filter(isAiProvider);
	const missing = providers.filter((connector) => connector.plugin && !connector.plugin.installed).map((connector) => connector.plugin!.slug);

	if (providers.length && !answer.ai_plugin.installed) {
		missing.unshift('ai');
	}

	return [...new Set(missing)];
}

/**
 * A type nobody gave a name to, made readable: `image_cdn` → "Image cdn".
 *
 * @param type The type as registered.
 */
export function humanizeType(type: string): string {
	const words = type.replace(/[_-]+/g, ' ').trim();

	return words ? words[0]!.toUpperCase() + words.slice(1) : '';
}
