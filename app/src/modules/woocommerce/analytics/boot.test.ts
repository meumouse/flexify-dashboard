import { describe, expect, it } from 'vitest';
import { routeOfPath } from './boot';

describe('routeOfPath', () => {
	const reports = ['revenue', 'orders'];

	it("opens the report WooCommerce's address names", () => {
		expect(routeOfPath('/analytics/revenue', reports)).toBe('/report/revenue');
		expect(routeOfPath('/analytics/settings', reports)).toBe('/settings');
	});

	it('falls back to the overview', () => {
		expect(routeOfPath('/analytics/overview', reports)).toBe('/');
		expect(routeOfPath('/analytics/unknown', reports)).toBe('/');
		expect(routeOfPath('/analytics', reports)).toBe('/');
	});
});
