import { describe, expect, it } from 'vitest';
import { countResults, healthScore, isHealthy, toHealthResult, type HealthResult, type HealthStatus } from './siteHealth';

const results = (statuses: HealthStatus[]): HealthResult[] => statuses.map((status, index) => ({ test: `t${index}`, label: `Test ${index}`, status, badge: '', description: '', actions: '' }));

describe('site health rules', () => {
	it('counts the results of each kind', () => {
		expect(countResults(results(['good', 'good', 'recommended', 'critical']))).toEqual({ good: 2, recommended: 1, critical: 1 });
	});

	it('scores as the native screen does: critical weighs 1.5, a recommendation 0.5', () => {
		expect(healthScore({ good: 10, recommended: 0, critical: 0 })).toBe(100);
		expect(healthScore({ good: 26, recommended: 5, critical: 1 })).toBe(100 - Math.ceil((4 / 32.5) * 100));
		expect(healthScore({ good: 0, recommended: 0, critical: 0 })).toBe(100);
	});

	it('is never healthy with a critical issue, whatever the score', () => {
		expect(isHealthy({ good: 100, recommended: 0, critical: 1 })).toBe(false);
		expect(isHealthy({ good: 9, recommended: 1, critical: 0 })).toBe(true);
		expect(isHealthy({ good: 1, recommended: 9, critical: 0 })).toBe(false);
	});

	it('reads a route answer, and treats an unknown status as a recommendation', () => {
		expect(toHealthResult({ test: 'https_status', label: 'HTTPS', status: 'good', badge: { label: 'Security' }, description: '<p>ok</p>', actions: '' }, 'x')).toMatchObject({ status: 'good', badge: 'Security', label: 'HTTPS' });
		expect(toHealthResult({ status: 'weird' }, 'Loopback')).toMatchObject({ status: 'recommended', label: 'Loopback' });
		expect(toHealthResult(null, 'Loopback').status).toBe('recommended');
	});
});
