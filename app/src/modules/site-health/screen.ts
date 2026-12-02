import { bootJson } from '@/core/boot';
import type { HealthResult } from '@/shared/wp/siteHealth';

/** Id of the JSON block `SiteHealthPage::get_boot_json()` prints next to the mount point. */
export const SITE_HEALTH_BOOT_ID = 'fd-site-health-page-data';

/** A section of the information about the site. */
export interface InfoSection {
	id: string;
	label: string;
	description: string;
	fields: { id: string; label: string; value: string }[];
}

/** What the page printed: one of the two views, with its data. */
export interface SiteHealthScreen {
	view: 'status' | 'info';
	status_url: string;
	info_url: string;
	ajax_url: string;
	count_nonce: string;
	/** Status: tests that ran with the page. */
	results?: HealthResult[];
	/** Status: tests the browser runs, one request each. */
	pending?: { id: string; label: string; url: string }[];
	/** Status: slow tests of plugins that only the native screen can run. */
	unrunnable?: number;
	/** Info: the sections. */
	sections?: InfoSection[];
	/** Info: the plain-text report. */
	report?: string;
	/** Info: route that answers the folder sizes, or '' where WordPress does not add them up. */
	sizes_url?: string;
}

const EMPTY: SiteHealthScreen = { view: 'status', status_url: '', info_url: '', ajax_url: '', count_nonce: '' };

/** The Site Health page as the PHP printed it. */
export function siteHealthScreen(): SiteHealthScreen {
	return bootJson<SiteHealthScreen>(SITE_HEALTH_BOOT_ID, EMPTY);
}
