import { bootJson } from '@/core/boot';

/** Id of the JSON block `PrivacyRequestsPage::get_boot_json()` prints next to the mount point. */
export const PRIVACY_BOOT_ID = 'fd-privacy-page-data';

/** What the page says about the requests it lists. */
export interface PrivacyScreen {
	/** The kind of request of this page. */
	type: 'export' | 'erase';
	tabs: { id: string; url: string }[];
	/** The statuses a request goes through, with core's labels. */
	statuses: { value: string; label: string }[];
	/** How many exporters (or erasers) the site has: the steps of a job. */
	steps: number;
	ajax_url: string;
	/** Whether this user may run the job (erasing asks for more than listing). */
	can_run: boolean;
}

/** A personal data request. */
export interface PrivacyRequest {
	id: number;
	email: string;
	/** `pending`, `confirmed`, `failed` or `completed`. */
	status: string;
	requested: string;
	confirmed: string;
	completed: string;
	/** For core's admin-ajax action that does the work on this request. */
	nonce: string;
}

const EMPTY: PrivacyScreen = { type: 'export', tabs: [], statuses: [], steps: 0, ajax_url: '', can_run: false };

/** The page as the PHP printed it. */
export function privacyScreen(): PrivacyScreen {
	return bootJson<PrivacyScreen>(PRIVACY_BOOT_ID, EMPTY);
}
