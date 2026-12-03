/**
 * WooCommerce → Settings as the panel receives it: the schema WooCommerce builds from a settings
 * section (`LegacySettingsPageAdapter`), printed by `StoreSettings::get_boot()`, and the pure rules
 * the form follows over it — which fields show, what changed, what goes back to the server.
 */

import { isFieldVisible as isSchemaFieldVisible, type SettingsField, type SettingsSchema, type SettingsValues } from '@/shared/settings/schema';
import { SUBSCRIPTIONS_VISIBILITY } from './subscriptionSettings';

// The form itself is not about the store; what it shares with the WordPress settings lives there.
export { changedFields, initialValues, relativeDate, sameValue, schemaFields, valuesToSave } from '@/shared/settings/schema';
export type { SettingsField, SettingsGroup, SettingsSchema, SettingsValues } from '@/shared/settings/schema';

export interface SettingsNavItem {
	id: string;
	label: string;
	url: string;
}

/** What the settings page starts from. */
export interface SettingsBoot {
	tab: string;
	section: string;
	/** `schema` for the generic form, or the name of a view of its own. */
	view: string;
	tabs: SettingsNavItem[];
	sections: SettingsNavItem[];
	schema: SettingsSchema | null;
	/** Values of a view of its own (not settings fields). */
	values: Record<string, unknown> | null;
	classic_url: string;
	ajax_url: string;
	nonce: string;
	/** The shipping zone WooCommerce's link asked for (`zone_id`: a number or `new`), or ''. */
	zone?: string;
	/** The payment gateway a payments section names, or ''. */
	gateway?: string;
	/** The e-mail an e-mails section names (`wc_email_new_order` → `new_order`), or ''. */
	email?: string;
}

/** What a save answers: the section as stored now, and what WooCommerce said about it. */
export interface SettingsSaveResult extends SettingsBoot {
	errors: string[];
	messages?: string[];
}

/** A setting as `wc/v3` lists it for a shipping method or a payment gateway. */
export interface ApiSetting {
	id: string;
	label: string;
	description?: string;
	type: string;
	value: unknown;
	default?: unknown;
	tip?: string;
	placeholder?: string;
	options?: Record<string, string>;
}

/**
 * Visibility WooCommerce applies with page scripts instead of schema metadata, for the core fields
 * where hiding the irrelevant ones matters. Field id → controller and the values that show it.
 */
export const CORE_VISIBILITY: Record<string, { controller: string; values: unknown[] }> = {
	woocommerce_all_except_countries: { controller: 'woocommerce_allowed_countries', values: ['all_except'] },
	woocommerce_specific_allowed_countries: { controller: 'woocommerce_allowed_countries', values: ['specific'] },
	woocommerce_specific_ship_to_countries: { controller: 'woocommerce_ship_to_countries', values: ['specific'] },
	woocommerce_email_reply_to_name: { controller: 'woocommerce_email_reply_to_enabled', values: [true] },
	woocommerce_email_reply_to_address: { controller: 'woocommerce_email_reply_to_enabled', values: [true] },
};

/**
 * Whether a field shows, given the values in the form right now: the schema's own rule, the rules of
 * extensions the panel knows (`SUBSCRIPTIONS_VISIBILITY`), then `CORE_VISIBILITY`. A hidden field keeps its value, and the server stores it as it was.
 */
export function isFieldVisible(field: SettingsField, values: SettingsValues): boolean {
	if (!isSchemaFieldVisible(field, values)) {
		return false;
	}

	const extension = SUBSCRIPTIONS_VISIBILITY[field.id];

	if (extension && !extension(values)) {
		return false;
	}

	const rule = CORE_VISIBILITY[field.id];

	return !rule || rule.values.includes(values[rule.controller]);
}

/** Setting types of `wc/v3` and how the settings form draws them; others link to the classic screen. */
const API_TYPES: Record<string, string> = {
	text: 'text',
	price: 'text',
	decimal: 'text',
	safe_text: 'text',
	number: 'number',
	email: 'email',
	textarea: 'textarea',
	select: 'select',
	checkbox: 'checkbox',
	multiselect: 'array',
	title: 'info',
};

/**
 * Settings as `wc/v3` lists them for a shipping method or a payment gateway (the `settings` object
 * of `shipping/zones/{id}/methods` and `payment_gateways`), as a settings schema the settings form
 * draws. Checkboxes come as `yes`/`no` and become booleans; `apiValuesToSave()` turns them back.
 */
export function apiSettingsSchema(settings: Record<string, ApiSetting>): SettingsSchema {
	const fields: SettingsField[] = Object.values(settings).map((setting) => {
		const type = API_TYPES[setting.type];

		return {
			id: setting.id,
			label: setting.label,
			type: type ?? setting.type,
			description: setting.description || setting.tip || '',
			value: setting.type === 'checkbox' ? setting.value === 'yes' : setting.type === 'multiselect' ? (Array.isArray(setting.value) ? setting.value : []) : (setting.value ?? ''),
			save: { adapter: type === 'info' ? 'none' : 'form_post', name: setting.id },
			options: setting.options ? Object.entries(setting.options).map(([value, label]) => ({ value, label })) : undefined,
			placeholder: setting.placeholder || undefined,
			drawn: type !== undefined,
		};
	});

	return { groups: [{ id: 'settings', title: '', description: '', fields }] };
}

/** The form's values as `wc/v3` takes settings back: strings, checkboxes as `yes`/`no`, lists as lists. */
export function apiValuesToSave(schema: SettingsSchema, values: SettingsValues): Record<string, string | string[]> {
	const result: Record<string, string | string[]> = {};

	for (const field of schema.groups.flatMap((group) => group.fields)) {
		if (!field.drawn || field.save.adapter !== 'form_post') {
			continue;
		}

		const value = values[field.id];

		result[field.id] = field.type === 'checkbox' ? (value === true ? 'yes' : 'no') : field.type === 'array' ? (Array.isArray(value) ? value.map(String) : []) : String(value ?? '');
	}

	return result;
}

/** The icon of each WooCommerce settings tab; a tab an extension adds gets the extension icon. */
export const SETTINGS_TAB_ICONS: Record<string, string> = {
	general: 'cog',
	products: 'package',
	tax: 'receipt',
	shipping: 'truck',
	checkout: 'credit-card',
	account: 'shield',
	email: 'envelope',
	integration: 'link',
	'site-visibility': 'eye',
	'point-of-sale': 'store',
	advanced: 'layers',
};

/** The icon name of a settings tab. */
export function settingsTabIcon(tab: string): string {
	return SETTINGS_TAB_ICONS[tab] ?? 'extension';
}
