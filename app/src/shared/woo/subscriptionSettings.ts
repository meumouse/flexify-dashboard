import type { SettingsValues } from '@/shared/settings/schema';

/**
 * When the fields of WooCommerce Subscriptions' settings show, as the plugin decides it.
 *
 * The plugin hides and shows them with its own scripts — `data-show-if-*` attributes on its classic
 * screen, and a `fieldOverrides` extension of WooCommerce's settings UI on the modern one — and takes
 * the attributes out of the schema the panel reads. These are the predicates of that extension
 * (`build/settings-ui.js` of Subscriptions 9.4), one per field id.
 */

const PREFIX = 'woocommerce_subscriptions';

/** A checkbox value as the schema or the plugin may carry it. */
const on = (value: unknown): boolean => value === true || value === 'yes' || value === '1' || value === 1;

const value = (values: SettingsValues, id: string): unknown => values[`${PREFIX}_${id}`];

/** Switching is on for at least one kind of product. */
const switching = (values: SettingsValues): boolean =>
	on(value(values, 'allow_switching_product_plans')) || on(value(values, 'allow_switching_variable')) || on(value(values, 'allow_switching_grouped'));

/** Switches are prorated on upgrades, or on upgrades and downgrades. */
const prorateSwitches = (values: SettingsValues): boolean => switching(values) && ['upgrades', 'upgrades_and_downgrades'].includes(String(value(values, 'switch_first_billing_behavior')));

/** The renewal count of fixed-term subscriptions is prorated on a switch. */
const prorateFixedTerm = (values: SettingsValues): boolean => switching(values) && value(values, 'switch_fixed_term_behavior') === 'prorate';

/** The first payment of a synchronised subscription is prorated. */
const prorateFirstPayment = (values: SettingsValues): boolean => value(values, 'first_billing_behavior') === 'prorate';

const gifting = (values: SettingsValues): boolean => on(values[`${PREFIX}_gifting_enable_gifting`]);

export const SUBSCRIPTIONS_VISIBILITY: Record<string, (values: SettingsValues) => boolean> = {
	[`${PREFIX}_apportion_sign_up_fee`]: switching,
	[`${PREFIX}_switch_fixed_term_behavior`]: switching,
	[`${PREFIX}_switch_button_text`]: switching,
	[`${PREFIX}_switch_first_billing_product_types_title`]: prorateSwitches,
	[`${PREFIX}_switch_first_billing_virtual`]: prorateSwitches,
	[`${PREFIX}_switch_first_billing_physical`]: prorateSwitches,
	// The "choose at least one" messages show only while neither kind is chosen.
	[`${PREFIX}_switch_first_billing_product_types_error`]: (values) =>
		prorateSwitches(values) && !on(value(values, 'switch_first_billing_virtual')) && !on(value(values, 'switch_first_billing_physical')),
	[`${PREFIX}_switch_fixed_term_product_types_title`]: prorateFixedTerm,
	[`${PREFIX}_switch_fixed_term_virtual`]: prorateFixedTerm,
	[`${PREFIX}_switch_fixed_term_physical`]: prorateFixedTerm,
	[`${PREFIX}_switch_fixed_term_product_types_error`]: (values) => prorateFixedTerm(values) && !on(value(values, 'switch_fixed_term_virtual')) && !on(value(values, 'switch_fixed_term_physical')),
	[`${PREFIX}_max_customer_suspensions_limit`]: (values) => on(value(values, 'max_customer_suspensions_enable')),
	[`${PREFIX}_max_customer_suspensions_per_period`]: (values) => on(value(values, 'max_customer_suspensions_enable')) && on(value(values, 'max_customer_suspensions_limit')),
	[`${PREFIX}_gifting_gifting_checkbox_text`]: gifting,
	[`${PREFIX}_gifting_downloadable_products`]: gifting,
	[`${PREFIX}_days_no_fee`]: (values) => value(values, 'first_billing_behavior') === 'full',
	[`${PREFIX}_prorate_types_heading`]: prorateFirstPayment,
	[`${PREFIX}_prorate_virtual`]: prorateFirstPayment,
	[`${PREFIX}_prorate_physical`]: prorateFirstPayment,
	[`${PREFIX}_prorate_types_help`]: prorateFirstPayment,
	[`${PREFIX}_prorate_types_error`]: (values) => prorateFirstPayment(values) && !on(value(values, 'prorate_virtual')) && !on(value(values, 'prorate_physical')),
	[`${PREFIX}_downloads_add_line_items`]: (values) => on(value(values, 'enable_downloadable_file_linking')),
	[`${PREFIX}_customer_notifications_offset`]: (values) => on(value(values, 'customer_notifications_enabled')),
	[`${PREFIX}_external_trigger_options_url_display`]: (values) => on(value(values, 'external_trigger_enabled')),
};
