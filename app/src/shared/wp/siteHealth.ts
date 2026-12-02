/**
 * Site Health as data: the result of a status test, and the rules WordPress applies over a set of
 * them — how many of each kind, and whether the site as a whole is "good".
 */

export type HealthStatus = 'good' | 'recommended' | 'critical';

/** The result of one status test. `description` and `actions` are HTML, cleaned before rendering. */
export interface HealthResult {
	test: string;
	label: string;
	status: HealthStatus;
	/** What the test is about: "Security", "Performance". */
	badge: string;
	description: string;
	actions: string;
}

export type HealthCounts = Record<HealthStatus, number>;

/** How many results of each kind. */
export function countResults(results: HealthResult[]): HealthCounts {
	const counts: HealthCounts = { good: 0, recommended: 0, critical: 0 };

	for (const result of results) {
		counts[result.status] += 1;
	}

	return counts;
}

/**
 * The score WordPress draws its verdict from, 0 to 100: a critical issue weighs one and a half
 * tests, a recommendation half of one. The same arithmetic as the native screen, so both agree.
 */
export function healthScore(counts: HealthCounts): number {
	const total = counts.good + counts.recommended + counts.critical * 1.5;

	if (!total) {
		return 100;
	}

	const failed = counts.recommended * 0.5 + counts.critical * 1.5;

	return 100 - Math.ceil((failed / total) * 100);
}

/** WordPress calls a site "good" from 80 up, as long as nothing is critical. */
export function isHealthy(counts: HealthCounts): boolean {
	return counts.critical === 0 && healthScore(counts) >= 80;
}

/**
 * A result as a route of `wp-site-health/v1/tests/…` answered it, in the shape the screen draws.
 * Anything missing becomes empty, and an unknown status a recommendation — never a silent "good".
 */
export function toHealthResult(raw: unknown, fallbackLabel: string): HealthResult {
	const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const text = (value: unknown) => (typeof value === 'string' ? value : '');
	const badge = data.badge && typeof data.badge === 'object' ? text((data.badge as Record<string, unknown>).label) : '';
	const status = text(data.status);

	return {
		test: text(data.test),
		label: text(data.label) || fallbackLabel,
		status: status === 'good' || status === 'critical' ? status : 'recommended',
		badge,
		description: text(data.description),
		actions: text(data.actions),
	};
}
