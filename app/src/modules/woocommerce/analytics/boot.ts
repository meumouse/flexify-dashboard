import { bootJson } from '@/core/boot';

/** What `AnalyticsPage::get_boot_json()` prints next to the mount point. */
export interface AnalyticsBoot {
	/** The Analytics path WooCommerce's link asked for, e.g. `/analytics/revenue`. */
	path: string;
	customers_url: string;
	stock_url: string;
	/** What extensions add to a report, by report key (`flexify-dashboard/woocommerce/analytics-reports`). */
	reports?: Record<string, { metrics?: unknown; columns?: unknown }>;
}

export const ANALYTICS_BOOT_ID = 'fd-analytics-page-data';

export function analyticsBoot(): AnalyticsBoot {
	return bootJson<AnalyticsBoot>(ANALYTICS_BOOT_ID, { path: '/analytics/overview', customers_url: '', stock_url: '' });
}

/**
 * The screen route of a WooCommerce Analytics path: `/analytics/revenue` → `/report/revenue`,
 * `/analytics/settings` → `/settings`, the overview and anything unknown → `/`.
 *
 * @param path The `path` of the address.
 * @param reports Keys of the reports the screen draws.
 */
export function routeOfPath(path: string, reports: string[]): string {
	const page = path.replace(/^\/analytics\/?/, '').split('/')[0];

	if (page === 'settings') {
		return '/settings';
	}

	return reports.includes(page) ? `/report/${page}` : '/';
}
