import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import { formatPrice } from '@/shared/woo/price';
import type { Address, Currency, Order, StoreData } from '@/shared/woo/types';

/**
 * Formatting shared by the orders list, the board, the preview, the details, the editor and the
 * printed sheet. Pure: no store, no request.
 */

export const ADDRESS_FIELDS: (keyof Address)[] = ['first_name', 'last_name', 'company', 'address_1', 'address_2', 'city', 'state', 'postcode', 'country', 'email', 'phone'];

export const emptyAddress = (): Address => ({
	first_name: '',
	last_name: '',
	company: '',
	address_1: '',
	address_2: '',
	city: '',
	state: '',
	postcode: '',
	country: '',
	email: '',
	phone: '',
});

/** Who placed the order: the billing name, else the company, else the email, else "Guest". */
export function customerName(order?: Order | null): string {
	const billing = order?.billing;
	const name = [billing?.first_name, billing?.last_name].filter(Boolean).join(' ').trim();

	return name || billing?.company || billing?.email || __('Guest');
}

export const orderTitle = (order?: Order | null): string => sprintf(__('Order #%s'), order?.number || order?.id || '');

/** `07 Oct 2026`, or `07 Oct 2026, 12:00` with the time. Empty for no date. */
export function formatDate(value?: string | null, withTime = false): string {
	if (!value) {
		return '';
	}

	const options: Intl.DateTimeFormatOptions = withTime
		? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
		: { day: '2-digit', month: 'short', year: 'numeric' };

	return new Intl.DateTimeFormat(undefined, options).format(new Date(value));
}

/**
 * "5 minutes ago" for what happened within a week; past that a relative time stops being easier to
 * read than the date, so the date is shown.
 *
 * @param value ISO date.
 * @param now Reference time (tests).
 */
export function relativeDate(value?: string | null, now = Date.now()): string {
	if (!value) {
		return '';
	}

	const seconds = Math.round((new Date(value).getTime() - now) / 1000);
	const abs = Math.abs(seconds);
	const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

	if (abs < 60) {
		return rtf.format(seconds, 'second');
	}

	if (abs < 3600) {
		return rtf.format(Math.round(seconds / 60), 'minute');
	}

	if (abs < 86400) {
		return rtf.format(Math.round(seconds / 3600), 'hour');
	}

	if (abs < 86400 * 7) {
		return rtf.format(Math.round(seconds / 86400), 'day');
	}

	return formatDate(value);
}

/**
 * Money of an order, which may be in another currency than the store's: the order's symbol wins.
 *
 * @param value Amount.
 * @param order The order (its `currency_symbol`).
 * @param currency The store currency (separators, position).
 */
export function orderPrice(value: string | number | null | undefined, order: Order | null | undefined, currency: Currency): string {
	if (value === '' || value === null || value === undefined) {
		return '';
	}

	return formatPrice(value, order?.currency_symbol ? { ...currency, symbol: htmlToText(order.currency_symbol) } : currency);
}

export const itemsCount = (order?: Order | null): number => (order?.line_items ?? []).reduce((total, item) => total + (Number(item.quantity) || 0), 0);

/** What was refunded, as a positive amount (`wc/v3` lists refunds as negative totals). */
export const totalRefunded = (order?: Order | null): number => (order?.refunds ?? []).reduce((total, refund) => total + Math.abs(Number(refund.total) || 0), 0);

export const itemsSubtotal = (order?: Order | null): number => (order?.line_items ?? []).reduce((total, item) => total + (Number(item.subtotal) || 0), 0);

export const shippingSummary = (order?: Order | null): { location: string; method: string } => ({
	location: [order?.shipping?.city, order?.shipping?.state].filter(Boolean).join(' / '),
	method: (order?.shipping_lines ?? [])
		.map((line) => line.method_title)
		.filter(Boolean)
		.join(', '),
});

/** The lines of an address, empty ones dropped. */
export function formatAddress(address?: Partial<Address> | null): string[] {
	return [
		[address?.first_name, address?.last_name].filter(Boolean).join(' '),
		address?.company,
		address?.address_1,
		address?.address_2,
		[address?.city, address?.state, address?.postcode].filter(Boolean).join(', '),
		address?.country,
	].filter((line): line is string => Boolean(line && String(line).trim()));
}

/** Whether an order has a shipping address worth showing. */
export const hasShippingAddress = (order?: Order | null): boolean =>
	Boolean(order?.shipping?.address_1 || order?.shipping?.city || order?.shipping?.first_name || order?.shipping?.company);

/** The order in the WooCommerce screen this one replaces (`fd_classic` keeps it from redirecting back). */
export function classicOrderUrl(id: number, store: Pick<StoreData, 'hpos'>, adminUrl: string): string {
	return store.hpos ? `${adminUrl}admin.php?page=wc-orders&action=edit&id=${id}&fd_classic=1` : `${adminUrl}post.php?post=${id}&action=edit&fd_classic=1`;
}

const ALLOWED_TAGS = ['A', 'B', 'BR', 'CODE', 'EM', 'I', 'LI', 'OL', 'P', 'SPAN', 'STRONG', 'UL'];
const DROPPED_TAGS = ['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'TEMPLATE'];

/**
 * Note HTML from WooCommerce and extensions, kept to simple formatting and safe links.
 *
 * Parsed inside a `<template>`, whose content is inert: nothing runs and nothing loads while it is
 * cleaned. This cleans HTML our API returned before rendering it; it reads nothing from the page.
 *
 * @param html The note.
 */
export function safeHtml(html?: string | null): string {
	const template = document.createElement('template');

	template.innerHTML = html ?? '';

	const clean = (node: Element | DocumentFragment) => {
		[...node.children].forEach((child) => {
			clean(child);

			if (DROPPED_TAGS.includes(child.tagName)) {
				child.remove();
				return;
			}

			if (!ALLOWED_TAGS.includes(child.tagName)) {
				child.replaceWith(...child.childNodes);
				return;
			}

			[...child.attributes].forEach((attribute) => {
				const keepHref = child.tagName === 'A' && attribute.name === 'href' && /^(https?:|mailto:|\/)/i.test(attribute.value.trim());

				if (!keepHref) {
					child.removeAttribute(attribute.name);
				}
			});

			if (child.tagName === 'A') {
				child.setAttribute('target', '_blank');
				child.setAttribute('rel', 'noopener noreferrer');
			}
		});
	};

	clean(template.content);

	const wrapper = document.createElement('div');

	wrapper.append(template.content.cloneNode(true));

	return wrapper.innerHTML;
}

const RELATIVE_PERIODS: Record<string, number> = { 7: 7, 30: 30, 90: 90 };

/**
 * The date filter of the list as the `after` parameter `wc/v3` takes: from the start of today, of the
 * last N days, of this month or of this year.
 *
 * @param value `today`, `7`, `30`, `90`, `month`, `year` or empty.
 * @param now Reference date (tests).
 */
export function dateRange(value: string, now = new Date()): Record<string, string> {
	if (!value) {
		return {};
	}

	const start = new Date(now);

	start.setHours(0, 0, 0, 0);

	if (value === 'month') {
		start.setDate(1);
	} else if (value === 'year') {
		start.setMonth(0, 1);
	} else if (RELATIVE_PERIODS[value]) {
		start.setDate(start.getDate() - (RELATIVE_PERIODS[value] - 1));
	}

	return { after: start.toISOString() };
}

/**
 * The orders as a CSV file, with a byte order mark so a spreadsheet opens the accents right.
 *
 * @param orders Rows to export.
 * @param statusLabel Label of a status slug.
 */
export function ordersCsv(orders: Order[], statusLabel: (slug: string) => string): string {
	const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
	const header = [__('Order'), __('Date'), __('Status'), __('Customer'), __('Email'), __('Phone'), __('Items'), __('Total'), __('Payment'), __('City'), __('State')];
	const lines = orders.map((order) =>
		[
			order.number,
			order.date_created,
			statusLabel(order.status),
			customerName(order),
			order.billing?.email,
			order.billing?.phone,
			itemsCount(order),
			order.total,
			order.payment_method_title,
			order.shipping?.city || order.billing?.city,
			order.shipping?.state || order.billing?.state,
		]
			.map(escape)
			.join(','),
	);

	return `﻿${[header.map(escape).join(','), ...lines].join('\n')}`;
}
