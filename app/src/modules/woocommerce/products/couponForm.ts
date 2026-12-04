import type { Coupon, CouponType } from '@/shared/woo/types';

/**
 * The coupon editor's form, the payload it becomes, the state a coupon is in and the code generator.
 */

export interface CouponForm {
	id: number | null;
	code: string;
	/** A `CouponType`; kept as a string because that is what the select speaks. */
	discount_type: string;
	amount: string;
	description: string;
	date_expires: string;
	free_shipping: boolean;
	individual_use: boolean;
	exclude_sale_items: boolean;
	minimum_amount: string;
	maximum_amount: string;
	usage_limit: string;
	usage_limit_per_user: string;
	email_restrictions: string;
	/** WooCommerce Subscriptions: how many renewals a recurring discount lasts; empty for all of them. A number field may hand a number. */
	number_payments: string | number;
}

/** The meta key WooCommerce Subscriptions keeps a recurring coupon's number of payments in. */
export const NUMBER_PAYMENTS_KEY = '_wcs_number_payments';

/** Whether the amount of a discount type is a percentage (WooCommerce's and Subscriptions' `*_percent`). */
export function isPercentType(type: string): boolean {
	return type === 'percent' || type.endsWith('_percent');
}

/** Whether a discount type applies to renewals, where Subscriptions lets it last a number of payments. */
export function isRecurringType(type: string): boolean {
	return type === 'recurring_fee' || type === 'recurring_percent';
}

export const emptyCouponForm = (): CouponForm => ({
	id: null,
	code: '',
	discount_type: 'percent',
	amount: '',
	description: '',
	date_expires: '',
	free_shipping: false,
	individual_use: false,
	exclude_sale_items: false,
	minimum_amount: '',
	maximum_amount: '',
	usage_limit: '',
	usage_limit_per_user: '',
	email_restrictions: '',
	number_payments: '',
});

const optional = (value: number | null | undefined): string => (value === null || value === undefined ? '' : String(value));

/**
 * The form of a saved coupon. A zero minimum or maximum spend is how WooCommerce says "none", so it
 * shows as an empty field.
 */
export function couponForm(coupon: Coupon, localize: (value: string) => string): CouponForm {
	return {
		id: coupon.id,
		code: coupon.code,
		discount_type: coupon.discount_type,
		amount: localize(coupon.amount),
		description: coupon.description || '',
		date_expires: coupon.date_expires ? String(coupon.date_expires).slice(0, 10) : '',
		free_shipping: Boolean(coupon.free_shipping),
		individual_use: Boolean(coupon.individual_use),
		exclude_sale_items: Boolean(coupon.exclude_sale_items),
		minimum_amount: Number(coupon.minimum_amount) ? localize(coupon.minimum_amount ?? '') : '',
		maximum_amount: Number(coupon.maximum_amount) ? localize(coupon.maximum_amount ?? '') : '',
		usage_limit: optional(coupon.usage_limit),
		usage_limit_per_user: optional(coupon.usage_limit_per_user),
		email_restrictions: (coupon.email_restrictions ?? []).join(', '),
		number_payments: String(coupon.meta_data?.find((entry) => entry.key === NUMBER_PAYMENTS_KEY)?.value ?? ''),
	};
}

/** The `wc/v3` payload; an expiry date means the end of that day. */
export function couponPayload(form: CouponForm, toDecimal: (value: string) => string): Record<string, unknown> {
	return {
		code: form.code.trim(),
		discount_type: form.discount_type as CouponType,
		amount: toDecimal(form.amount) || '0',
		description: form.description,
		date_expires: form.date_expires ? `${form.date_expires}T23:59:59` : null,
		free_shipping: form.free_shipping,
		individual_use: form.individual_use,
		exclude_sale_items: form.exclude_sale_items,
		minimum_amount: toDecimal(form.minimum_amount),
		maximum_amount: toDecimal(form.maximum_amount),
		usage_limit: form.usage_limit === '' ? null : Number(form.usage_limit),
		usage_limit_per_user: form.usage_limit_per_user === '' ? null : Number(form.usage_limit_per_user),
		email_restrictions: form.email_restrictions
			.split(',')
			.map((email) => email.trim())
			.filter(Boolean),
		// Only a recurring discount lasts a number of payments; any other type clears it.
		...(isRecurringType(form.discount_type) || String(form.number_payments) !== ''
			? { meta_data: [{ key: NUMBER_PAYMENTS_KEY, value: isRecurringType(form.discount_type) ? String(form.number_payments).trim() : '' }] }
			: {}),
	};
}

/** Where a coupon stands: not published, past its date, out of uses, or usable. */
export function couponState(coupon: Coupon, now = new Date()): 'draft' | 'expired' | 'used-up' | 'active' {
	if (coupon.status !== 'publish') {
		return 'draft';
	}

	if (coupon.date_expires && new Date(coupon.date_expires) < now) {
		return 'expired';
	}

	if (coupon.usage_limit && (coupon.usage_count ?? 0) >= coupon.usage_limit) {
		return 'used-up';
	}

	return 'active';
}

/** Letters and digits that cannot be mistaken for one another (no I, O, 0 or 1). */
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** An eight-character code from the browser's random source. */
export function couponCode(): string {
	return Array.from(crypto.getRandomValues(new Uint32Array(8)), (value) => CODE_CHARS[value % CODE_CHARS.length]).join('');
}
