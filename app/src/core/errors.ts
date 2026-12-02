import { ApiError } from './api/client';
import { __ } from './i18n';

/**
 * Text to show the user for a failed request or a thrown error.
 *
 * The REST API writes its messages for people ("Sorry, you are not allowed to edit this post."), and
 * the client gives network failures a sentence of its own, so an ApiError's message is shown as it
 * is. Anything else is a bug, not something the user can act on: it gets a generic sentence instead
 * of a stack-trace-looking text.
 *
 * @param error What was thrown.
 */
export function errorMessage(error: unknown): string {
	if (error instanceof ApiError) {
		return error.message || __('The request failed.');
	}

	return __('Something went wrong. Try again.');
}

/** Whether a request was cancelled on purpose (a newer one replaced it): not an error to show. */
export function isAbort(error: unknown): boolean {
	return error instanceof DOMException && error.name === 'AbortError';
}

/**
 * Whether the API said the record is not there (404) or not the user's to see (403). Only then may a
 * screen say "not found": a server that failed to answer (502, a network error) knows nothing about
 * the record, and saying it is gone would send the user away from something that still exists.
 *
 * @param error What was thrown.
 */
export function isNotFound(error: unknown): boolean {
	return error instanceof ApiError && (error.status === 404 || error.status === 403);
}
