import { __ } from '@/core/i18n';
import { ApiError, type FieldErrors } from './client';

/**
 * A call to one of the plugin's admin-ajax actions, for the data that only exists inside an admin
 * request (AGENTS.md, section 1: WooCommerce's settings tabs, for one, are registered only there).
 *
 * The action and nonce go in the address, the payload as JSON in the body; the handler answers with
 * `wp_send_json_success()` / `wp_send_json_error()`. A refusal becomes an `ApiError` with the
 * handler's message, the same error the REST client throws, so screens handle both alike.
 *
 * @param url `admin-ajax.php` as the page printed it.
 * @param action The `wp_ajax_{action}` name.
 * @param nonce The action's nonce, sent as `_ajax_nonce`.
 * @param payload Body of the request.
 */
export async function postAdminAjax<T>(url: string, action: string, nonce: string, payload: unknown): Promise<T> {
	const address = new URL(url, window.location.href);

	address.searchParams.set('action', action);
	address.searchParams.set('_ajax_nonce', nonce);

	let response: Response;

	try {
		response = await fetch(address, {
			method: 'POST',
			credentials: 'same-origin',
			headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
			body: JSON.stringify(payload),
		});
	} catch {
		throw new ApiError(__('Could not reach the server. Check your connection and try again.'), 'network_error', 0);
	}

	const body = (await response.json().catch(() => null)) as { success?: boolean; data?: unknown } | null;

	if (response.ok && body?.success) {
		return body.data as T;
	}

	const data = (body?.data ?? {}) as { message?: string; fields?: FieldErrors };

	throw new ApiError(data.message || __('Something went wrong. Try again.'), 'ajax_error', response.status, data.fields ?? {});
}

/** A form value: text, a list (`name[]`), or a map (`name[key]`, or `name[key][]` for a list). */
export type FormValue = string | number | boolean | (string | number)[] | Record<string, string | number | (string | number)[]>;

/**
 * A call to an admin-ajax action that reads `$_POST` the way a form posts it — WooCommerce's own
 * import and export actions. Lists go as `name[]`, maps as `name[key]` (`name[key][]` for a list).
 *
 * @param url `admin-ajax.php` as the page printed it.
 * @param fields The form fields, `action` and the nonce field included.
 */
export async function postAdminAjaxForm<T>(url: string, fields: Record<string, FormValue | undefined>): Promise<T> {
	const body = new URLSearchParams();

	for (const [name, value] of Object.entries(fields)) {
		if (value === undefined) {
			continue;
		}

		if (Array.isArray(value)) {
			value.forEach((item) => body.append(`${name}[]`, String(item)));
		} else if (typeof value === 'object') {
			Object.entries(value).forEach(([key, item]) =>
				Array.isArray(item) ? item.forEach((entry) => body.append(`${name}[${key}][]`, String(entry))) : body.append(`${name}[${key}]`, String(item)),
			);
		} else {
			body.append(name, String(value));
		}
	}

	return send<T>(url, { body });
}

/**
 * Upload a file to an admin-ajax action, with other fields beside it.
 *
 * @param url `admin-ajax.php` as the page printed it.
 * @param fields `action`, the nonce and anything else the action reads.
 * @param file The file and the field it goes in.
 */
export async function uploadAdminAjax<T>(url: string, fields: Record<string, string>, file: { name: string; file: File }): Promise<T> {
	const body = new FormData();

	Object.entries(fields).forEach(([name, value]) => body.append(name, value));
	body.append(file.name, file.file);

	return send<T>(url, { body });
}

async function send<T>(url: string, init: { body: BodyInit }): Promise<T> {
	let response: Response;

	try {
		response = await fetch(new URL(url, window.location.href), { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json' }, body: init.body });
	} catch {
		throw new ApiError(__('Could not reach the server. Check your connection and try again.'), 'network_error', 0);
	}

	const body = (await response.json().catch(() => null)) as { success?: boolean; data?: unknown } | null;

	if (response.ok && body?.success) {
		return body.data as T;
	}

	const data = (body?.data ?? {}) as { message?: string };

	throw new ApiError(data.message || __('Something went wrong. Try again.'), 'ajax_error', response.status);
}
