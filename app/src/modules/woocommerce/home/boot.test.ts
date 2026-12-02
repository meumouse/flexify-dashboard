import { describe, expect, it } from 'vitest';
import { routeOfHomePath } from './boot';

describe('routeOfHomePath', () => {
	it("opens the page WooCommerce's path names", () => {
		expect(routeOfHomePath('/marketing/campaigns')).toBe('/marketing');
		expect(routeOfHomePath('/extensions')).toBe('/extensions');
		expect(routeOfHomePath('/')).toBe('/');
		expect(routeOfHomePath('/unknown')).toBe('/');
	});
});
