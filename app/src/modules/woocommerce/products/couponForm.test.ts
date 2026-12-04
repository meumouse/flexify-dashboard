import { describe, expect, it } from 'vitest';
import type { Coupon } from '@/shared/woo/types';
import { couponForm, couponPayload, emptyCouponForm, isPercentType, isRecurringType, NUMBER_PAYMENTS_KEY } from './couponForm';

const same = (value: string) => value;

describe('WooCommerce Subscriptions coupons', () => {
	it('knows the percentage types, the plugin’s included', () => {
		expect(isPercentType('percent')).toBe(true);
		expect(isPercentType('recurring_percent')).toBe(true);
		expect(isPercentType('sign_up_fee_percent')).toBe(true);
		expect(isPercentType('recurring_fee')).toBe(false);
	});

	it('limits a recurring discount to a number of payments, and clears it for any other type', () => {
		const recurring = { ...emptyCouponForm(), code: 'clube', discount_type: 'recurring_percent', amount: '10', number_payments: '3' };

		expect(isRecurringType(recurring.discount_type)).toBe(true);
		expect(couponPayload(recurring, same).meta_data).toEqual([{ key: NUMBER_PAYMENTS_KEY, value: '3' }]);
		// The number field hands a number, not a string.
		expect(couponPayload({ ...recurring, number_payments: 3 }, same).meta_data).toEqual([{ key: NUMBER_PAYMENTS_KEY, value: '3' }]);
		expect(couponPayload({ ...recurring, discount_type: 'percent' }, same).meta_data).toEqual([{ key: NUMBER_PAYMENTS_KEY, value: '' }]);
		expect(couponPayload({ ...recurring, discount_type: 'percent', number_payments: '' }, same).meta_data).toBeUndefined();
	});

	it('reads the number of payments of a saved coupon', () => {
		const coupon = { id: 4, code: 'clube', amount: '10', discount_type: 'recurring_fee', meta_data: [{ key: NUMBER_PAYMENTS_KEY, value: '6' }] } as Coupon;

		expect(couponForm(coupon, same).number_payments).toBe('6');
	});
});
