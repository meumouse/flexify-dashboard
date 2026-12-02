import { htmlToText } from '@/core/html';
import type { Order, Product, Variation } from '@/shared/woo/types';

/**
 * The lines of the order editor and the `wc/v3` payload they become. Pure, so the arithmetic that
 * WooCommerce is picky about (line totals, coupons re-applied) is tested on its own.
 *
 * Lines the order already had carry their `id`; removing one marks it `removed`, because `wc/v3`
 * deletes a line by receiving it with nothing (quantity 0, a null method or name). New lines are
 * simply dropped when removed.
 */

export interface ItemLine {
	key: string;
	id?: number;
	product_id: number;
	variation_id: number;
	name: string;
	sku: string;
	image: string;
	price: number;
	/** Unit subtotal before discounts, to send line totals when the quantity changes. */
	unitSubtotal?: number;
	quantity: number;
	removed: boolean;
}

export interface ShippingLine {
	key: string;
	id?: number;
	method_id: string;
	method_title: string;
	total: string;
	removed: boolean;
}

export interface FeeLine {
	key: string;
	id?: number;
	name: string;
	total: string;
	removed: boolean;
}

export interface CouponLine {
	key: string;
	id?: number;
	code: string;
	removed: boolean;
}

let counter = 0;

/** A key for a line, stable while it is on screen. */
export const nextLineKey = (): string => `line-${(counter += 1)}`;

/** The lines of a saved order, as the editor holds them. */
export function linesFromOrder(order: Order, localize: (value: string) => string) {
	return {
		items: (order.line_items ?? []).map<ItemLine>((item) => ({
			key: nextLineKey(),
			id: item.id,
			product_id: item.product_id,
			variation_id: item.variation_id ?? 0,
			name: htmlToText(item.name),
			sku: item.sku,
			image: item.image?.src || '',
			price: Number(item.price) || 0,
			unitSubtotal: (Number(item.subtotal) || 0) / (Number(item.quantity) || 1),
			quantity: Number(item.quantity) || 1,
			removed: false,
		})),
		shipping: (order.shipping_lines ?? []).map<ShippingLine>((line) => ({
			key: nextLineKey(),
			id: line.id,
			method_id: line.method_id || 'other',
			method_title: htmlToText(line.method_title),
			total: localize(line.total),
			removed: false,
		})),
		fees: (order.fee_lines ?? []).map<FeeLine>((line) => ({ key: nextLineKey(), id: line.id, name: htmlToText(line.name), total: localize(line.total), removed: false })),
		coupons: (order.coupon_lines ?? []).map<CouponLine>((line) => ({ key: nextLineKey(), id: line.id, code: line.code, removed: false })),
	};
}

/**
 * Add a product (or one of its variations) to the lines; a product already added as a new line
 * gets one more unit instead of a second line.
 */
export function addItem(lines: ItemLine[], product: Product, variation: Variation | null = null): ItemLine[] {
	const variationId = variation?.id ?? 0;
	const existing = lines.find((line) => !line.removed && !line.id && line.product_id === product.id && line.variation_id === variationId);

	if (existing) {
		return lines.map((line) => (line === existing ? { ...line, quantity: line.quantity + 1 } : line));
	}

	const attributes = (variation?.attributes ?? []).map((attribute) => attribute.option).join(', ');
	const name = htmlToText(product.name);

	return [
		...lines,
		{
			key: nextLineKey(),
			product_id: product.id,
			variation_id: variationId,
			name: attributes ? `${name} - ${attributes}` : name,
			sku: variation?.sku || product.sku || '',
			image: variation?.image?.src || product.images?.[0]?.src || '',
			price: Number(variation?.price ?? product.price) || 0,
			quantity: 1,
			removed: false,
		},
	];
}

/** Remove a line: a saved one is marked, a new one is dropped. */
export function removeLine<T extends { key: string; id?: number; removed: boolean }>(lines: T[], line: T): T[] {
	return line.id ? lines.map((item) => (item.key === line.key ? { ...item, removed: true } : item)) : lines.filter((item) => item.key !== line.key);
}

const couponCodes = (list: { code: string; removed?: boolean }[]) =>
	list
		.filter((coupon) => !coupon.removed)
		.map((coupon) => coupon.code.toLowerCase())
		.sort()
		.join('|');

/**
 * The line changes as `wc/v3` takes them.
 *
 * - A saved item whose quantity did not change is not sent.
 * - A changed quantity goes with the line subtotal and total: WooCommerce keeps the old totals when
 *   only the quantity is sent.
 * - Coupons: the v3 API replaces the whole list, and sending it again also recalculates discounts
 *   after item changes, so it goes whenever the codes changed or items changed on an order with
 *   coupons.
 *
 * @param state Editor lines and the order they came from (none for a new order).
 * @param options `decimals` of the currency and `toDecimal` for typed amounts.
 */
export function orderLinesPayload(
	state: { order: Order | null; items: ItemLine[]; shipping: ShippingLine[]; fees: FeeLine[]; coupons: CouponLine[] },
	options: { decimals: number; toDecimal: (value: string) => string },
): Record<string, unknown> {
	const { order, items, shipping, fees, coupons } = state;
	const originalCoupons = couponCodes((order?.coupon_lines ?? []).map((line) => ({ code: line.code })));
	const couponsChanged = couponCodes(coupons) !== originalCoupons;
	const visibleCoupons = coupons.filter((coupon) => !coupon.removed);

	const lineItems = items
		.map((line) => {
			if (!line.id) {
				return { product_id: line.product_id, ...(line.variation_id ? { variation_id: line.variation_id } : {}), quantity: Number(line.quantity) || 1 };
			}

			if (line.removed) {
				return { id: line.id, quantity: 0 };
			}

			const quantity = Number(line.quantity) || 1;
			const original = order?.line_items?.find((item) => item.id === line.id);

			if (original && Number(original.quantity) === quantity) {
				return null;
			}

			const subtotal = ((line.unitSubtotal ?? 0) * quantity).toFixed(options.decimals);

			return { id: line.id, quantity, subtotal, total: subtotal };
		})
		.filter(Boolean);

	const hasCoupons = visibleCoupons.length > 0 || originalCoupons !== '';

	return {
		line_items: lineItems,
		shipping_lines: shipping.map((line) =>
			line.id && line.removed
				? { id: line.id, method_id: null }
				: { ...(line.id ? { id: line.id } : {}), method_id: line.method_id, method_title: line.method_title, total: options.toDecimal(line.total) || '0' },
		),
		fee_lines: fees.map((line) =>
			line.id && line.removed ? { id: line.id, name: null } : { ...(line.id ? { id: line.id } : {}), name: line.name.trim(), total: options.toDecimal(line.total) || '0', tax_status: 'none' },
		),
		...(couponsChanged || (hasCoupons && lineItems.length) ? { coupon_lines: visibleCoupons.map((coupon) => ({ code: coupon.code })) } : {}),
	};
}

/** Subtotal, shipping, fees and the estimate shown before WooCommerce applies coupons and taxes. */
export function orderEstimate(items: ItemLine[], shipping: ShippingLine[], fees: FeeLine[], toDecimal: (value: string) => string) {
	const subtotal = items.filter((line) => !line.removed).reduce((total, line) => total + (Number(line.price) || 0) * (Number(line.quantity) || 0), 0);
	const shippingTotal = shipping.filter((line) => !line.removed).reduce((total, line) => total + (Number(toDecimal(line.total)) || 0), 0);
	const feesTotal = fees.filter((line) => !line.removed).reduce((total, line) => total + (Number(toDecimal(line.total)) || 0), 0);

	return { subtotal, shipping: shippingTotal, fees: feesTotal, total: subtotal + shippingTotal + feesTotal };
}

/** Refund lines from a quantity per item: the share of the line total and of each tax. */
export function refundLineItems(
	lines: { id: number; quantity: number; originalQuantity: number; total: number; taxes: { id: number; total: string }[] }[],
): Record<string, unknown>[] {
	return lines
		.filter((line) => Number(line.quantity) > 0)
		.map((line) => {
			const ratio = line.originalQuantity ? Number(line.quantity) / line.originalQuantity : 0;

			return {
				id: line.id,
				quantity: Number(line.quantity),
				refund_total: Number((line.total * ratio).toFixed(4)),
				refund_tax: line.taxes.map((tax) => ({ id: tax.id, refund_total: Number(((Number(tax.total) || 0) * ratio).toFixed(4)) })),
			};
		});
}
