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
