import type { ScreenBoot } from './boot';

/**
 * A screen as data: what its page would have printed, asked from the screen's own address.
 *
 * Much of what a screen starts from only exists inside an admin request for its address (the help
 * tabs, the notices, the menu, what plugins register on that page), so it has no REST route. The
 * shell asks the address itself with a header, and the PHP answers the data and nothing around it
 * (`ScreenContext` on the PHP side).
 */

/** Request header that asks an admin address for its screen as data. */
export const SCREEN_HEADER = 'X-Flexify-Screen';

/** The screen of an address, as the PHP answers it. */
export interface ScreenContext extends Required<ScreenBoot> {
	/** Vite entry of the screen, e.g. `entries/users.ts`. */
	entry: string;
	/** Id of the element the screen mounts on. */
	mount: string;
	/** The document title WordPress computed for the screen. */
	title: string;
	/** The body classes plugins added for the screen. */
	body_class: string;
	/** A fresh REST nonce for the signed-in user. */
	rest_nonce: string;
}

/** What asking an address came to. */
export type ScreenAnswer =
	| { kind: 'screen'; context: ScreenContext }
	/** WordPress redirects this address; the fragment is kept, which a followed redirect would lose. */
	| { kind: 'redirect'; to: string }
	/** Not a screen of the panel (or not for this user, or not right now): load it as a page. */
	| { kind: 'page' };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Read an answer, trusting nothing about its shape: it comes from a page other plugins run on.
 *
 * @param body The parsed JSON body.
 */
export function parseScreenAnswer(body: unknown): ScreenAnswer {
	if (!isRecord(body)) {
		return { kind: 'page' };
	}

	if (typeof body.redirect === 'string' && body.redirect) {
		return { kind: 'redirect', to: body.redirect };
	}

	if (typeof body.entry !== 'string' || !body.entry || typeof body.mount !== 'string' || !body.mount) {
		return { kind: 'page' };
	}

	const attrs: Record<string, string> = {};

	if (isRecord(body.attrs)) {
		Object.entries(body.attrs).forEach(([name, value]) => {
			attrs[name] = String(value);
		});
	}

	return {
		kind: 'screen',
		context: {
			entry: body.entry,
			mount: body.mount,
			attrs,
			json: isRecord(body.json) ? body.json : {},
			title: typeof body.title === 'string' ? body.title : '',
			body_class: typeof body.body_class === 'string' ? body.body_class : '',
			rest_nonce: typeof body.rest_nonce === 'string' ? body.rest_nonce : '',
		},
	};
}

/**
 * Ask an admin address for its screen.
 *
 * Never throws: whatever goes wrong (the network, a login page, a fatal error printed as HTML) is
 * answered as "load it as a page", which is what the browser would have done without the shell.
 *
 * @param address The address of the screen. Its fragment is not sent.
 * @param signal Aborts the request when a newer navigation replaces this one.
 */
export async function fetchScreen(address: string, signal?: AbortSignal): Promise<ScreenAnswer> {
	try {
		const url = new URL(address, window.location.href);

		url.hash = '';

		const response = await fetch(url, { headers: { [SCREEN_HEADER]: '1' }, credentials: 'same-origin', redirect: 'manual', signal });

		if (!response.ok || !(response.headers.get('content-type') ?? '').includes('application/json')) {
			return { kind: 'page' };
		}

		return parseScreenAnswer(await response.json());
	} catch {
		return { kind: 'page' };
	}
}
