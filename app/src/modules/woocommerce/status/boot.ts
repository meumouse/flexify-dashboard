import { bootJson } from '@/core/boot';

/** What `StatusPage::get_boot_json()` prints next to the mount point. */
export interface StatusBoot {
	/** The route of the tab WooCommerce's address asked for. */
	route: string;
	classic_url: string;
}

export function statusBoot(): StatusBoot {
	return bootJson<StatusBoot>('fd-status-page-data', { route: '/', classic_url: '' });
}
