import { DEFAULT_CURRENCY as JS_DEFAULT_CURRENCY, formatPrice as jsFormatPrice, parsePrice as jsParsePrice } from '@/shared/wooPrice.js';
import type { Currency } from '@/shared/woo/types';

/**
 * The money helpers are shared with the Vue pages; this module only puts types on them so the
 * formatting rules stay in one place while both frontends exist.
 */

export const DEFAULT_CURRENCY = JS_DEFAULT_CURRENCY as Currency;

export const formatPrice = (value: string | number | null | undefined, currency: Currency = DEFAULT_CURRENCY): string => jsFormatPrice(value as string | number, currency);

export const parsePrice = (value: string | number | null | undefined, currency: Currency = DEFAULT_CURRENCY): string => jsParsePrice(value as string | number, currency);

/**
 * A decimal from the API (`59.90`) as the user types it in this store (`59,90`), for a form field.
 * Only the decimal point changes: grouping would make the value harder to edit.
 */
export const localizeDecimal = (value: string | number | null | undefined, currency: Currency = DEFAULT_CURRENCY): string =>
	value === '' || value === null || value === undefined ? '' : String(value).replace('.', currency.decimal_separator || ',');
