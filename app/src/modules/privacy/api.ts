import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { toValue, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { postAdminAjaxForm } from '@/core/api/ajax';
import { query } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import { useToasts } from '@/composables/useToasts';
import { runPrivacyJob, type JobPage, type JobResult } from './jobs';
import { privacyScreen, type PrivacyRequest } from './screen';

/**
 * Personal data requests, through the panel's `privacy/requests` routes; the work on a request
 * (building the file, erasing the data) goes through core's own admin-ajax actions.
 */

/** Filters of a page of requests. */
export interface RequestsParams {
	status: string;
	search: string;
	page: number;
}

const KEY = ['privacy-requests'];

/** A page of the requests of this page's kind. */
export function useRequests(params: MaybeRefOrGetter<RequestsParams>) {
	const { panel } = useApi();
	const screen = privacyScreen();

	return useQuery({
		key: () => [...KEY, screen.type, { ...toValue(params) }],
		query: () => {
			const { status, search, page } = toValue(params);

			return panel.requestPage<PrivacyRequest>(`privacy/requests/${screen.type}${query({ status: status ? `request-${status}` : '', search, page, per_page: 20 })}`);
		},
		placeholderData: (previous) => previous,
	});
}

/** Every write over a request; each one reports what happened and reads the list again. */
export function useRequestActions() {
	const { panel } = useApi();
	const screen = privacyScreen();
	const toasts = useToasts();
	const cache = useQueryCache();
	const base = `privacy/requests/${screen.type}`;

	const action = <T>(request: (input: T) => Promise<unknown>, message: string) =>
		useMutation({
			mutation: request,
			onSuccess: () => {
				toasts.success(message);
				refreshQueries(cache, KEY);
			},
			onError: (error) => toasts.error(errorMessage(error)),
		});

	return {
		/** A failure is not toasted: the form shows it under the field. */
		create: useMutation({
			mutation: (input: { identifier: string; confirm: boolean }) => panel.request<PrivacyRequest>('POST', base, input),
			onSuccess: (_request, { confirm }) => {
				toasts.success(confirm ? __('Confirmation request sent') : __('Request added'));
				refreshQueries(cache, KEY);
			},
		}),
		resend: action((id: number) => panel.request('POST', `${base}/${id}/resend`), __('Confirmation request sent again')),
		complete: action((id: number) => panel.request('POST', `${base}/${id}/complete`), __('Request marked as completed')),
		remove: action((id: number) => panel.request('DELETE', `${base}/${id}`), __('Request deleted')),
		refresh: () => refreshQueries(cache, KEY),
	};
}

/**
 * Run the job of a request: every exporter, or every eraser, of the site.
 *
 * @param request The request.
 * @param sendAsEmail Export only: mail the file's link to the person instead of answering it.
 * @param onProgress Share of the steps finished, 0 to 1.
 */
export function runRequestJob(request: PrivacyRequest, sendAsEmail: boolean, onProgress: (share: number) => void): Promise<JobResult> {
	const screen = privacyScreen();
	const exporting = screen.type === 'export';

	return runPrivacyJob(
		screen.steps,
		(step, page) =>
			postAdminAjaxForm<JobPage>(screen.ajax_url, {
				action: exporting ? 'wp-privacy-export-personal-data' : 'wp-privacy-erase-personal-data',
				id: request.id,
				page,
				security: request.nonce,
				...(exporting ? { exporter: step, sendAsEmail: sendAsEmail ? 'true' : 'false' } : { eraser: step }),
			}),
		onProgress,
	);
}
