import { describe, expect, it } from 'vitest';
import { isFieldVisible, type SettingsField } from './settings';

const field = (id: string, type = 'checkbox'): SettingsField => ({ id: `woocommerce_subscriptions_${id}`, label: id, type, value: '', drawn: true }) as SettingsField;
const values = (entries: Record<string, unknown>) => Object.fromEntries(Object.entries(entries).map(([key, value]) => [`woocommerce_subscriptions_${key}`, value]));

describe('WooCommerce Subscriptions settings visibility', () => {
	it('shows the switching options only once switching is on for some product', () => {
		expect(isFieldVisible(field('switch_button_text', 'text'), values({ allow_switching_variable: false }))).toBe(false);
		expect(isFieldVisible(field('switch_button_text', 'text'), values({ allow_switching_variable: true }))).toBe(true);
	});

	it('asks for the product types only when switches are prorated, and complains while none is chosen', () => {
		const prorated = { allow_switching_grouped: true, switch_first_billing_behavior: 'upgrades' };

		expect(isFieldVisible(field('switch_first_billing_virtual'), values({ ...prorated, switch_first_billing_behavior: 'full' }))).toBe(false);
		expect(isFieldVisible(field('switch_first_billing_virtual'), values(prorated))).toBe(true);
		expect(isFieldVisible(field('switch_first_billing_product_types_error', 'info'), values(prorated))).toBe(true);
		expect(isFieldVisible(field('switch_first_billing_product_types_error', 'info'), values({ ...prorated, switch_first_billing_virtual: true }))).toBe(false);
	});

	it('shows the suspensions per period only with suspensions and their limit on', () => {
		expect(isFieldVisible(field('max_customer_suspensions_per_period', 'integer'), values({ max_customer_suspensions_enable: true, max_customer_suspensions_limit: false }))).toBe(false);
		expect(isFieldVisible(field('max_customer_suspensions_per_period', 'integer'), values({ max_customer_suspensions_enable: false, max_customer_suspensions_limit: true }))).toBe(false);
		expect(isFieldVisible(field('max_customer_suspensions_per_period', 'integer'), values({ max_customer_suspensions_enable: true, max_customer_suspensions_limit: true }))).toBe(true);
	});

	it('swaps the sign-up cutoff and the proration types with the first billing behaviour', () => {
		expect(isFieldVisible(field('days_no_fee', 'number'), values({ first_billing_behavior: 'full' }))).toBe(true);
		expect(isFieldVisible(field('prorate_virtual'), values({ first_billing_behavior: 'full' }))).toBe(false);
		expect(isFieldVisible(field('days_no_fee', 'number'), values({ first_billing_behavior: 'prorate' }))).toBe(false);
		expect(isFieldVisible(field('prorate_virtual'), values({ first_billing_behavior: 'prorate' }))).toBe(true);
	});

	it('leaves fields it has no rule for alone', () => {
		expect(isFieldVisible(field('multiple_purchase'), values({}))).toBe(true);
	});
});
