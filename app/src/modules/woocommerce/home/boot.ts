import { bootJson } from '@/core/boot';

/** What `HomePage::get_boot_json()` prints next to the mount point. */
export interface HomeBoot {
	/** The `path` WooCommerce's address asked for: `/`, `/marketing…` or `/extensions…`. */
	path: string;
	/** Directory names of the installed plugins, to mark what of the catalog is already here. */
	installed: string[];
	country: string;
	locale: string;
	plugin_install_url: string;
}

export function homeBoot(): HomeBoot {
	return bootJson<HomeBoot>('fd-store-home-page-data', { path: '/', installed: [], country: '', locale: '', plugin_install_url: '' });
}

/** The screen route of a WooCommerce home path: `/marketing/…` → `/marketing`, `/extensions…` → `/extensions`. */
export function routeOfHomePath(path: string): string {
	if (path.startsWith('/marketing')) return '/marketing';
	if (path.startsWith('/extensions')) return '/extensions';

	return '/';
}
