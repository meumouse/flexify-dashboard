import type { Component } from 'vue';
import CheckboxControl from './CheckboxControl.vue';
import ColorControl from './ColorControl.vue';
import CopyUrlControl from './CopyUrlControl.vue';
import DateControl from './DateControl.vue';
import ImageControl from './ImageControl.vue';
import InfoControl from './InfoControl.vue';
import ListControl from './ListControl.vue';
import PresetControl from './PresetControl.vue';
import RadioControl from './RadioControl.vue';
import RelativeDateControl from './RelativeDateControl.vue';
import SelectControl from './SelectControl.vue';
import TextareaControl from './TextareaControl.vue';
import TextControl from './TextControl.vue';

/** How a settings field type is drawn. */
export interface SettingsControl {
	/** Receives `field` and `v-model`. */
	component: Component;
	/** The control prints its own label and description (a checkbox), so no `FormField` around it. */
	ownsLabel?: boolean;
	/** The control is several inputs answering one question: `FormField group` (fieldset/legend). */
	group?: boolean;
	/** The field shows something and stores nothing (an address to copy): drawn though it is not saved. */
	display?: boolean;
}

const text: SettingsControl = { component: TextControl };

const controls = new Map<string, SettingsControl>([
	['text', text],
	['email', text],
	['url', text],
	['tel', text],
	['password', text],
	['number', text],
	['integer', text],
	['date', { component: DateControl }],
	['time', text],
	['datetime-local', { component: DateControl }],
	['textarea', { component: TextareaControl }],
	['checkbox', { component: CheckboxControl, ownsLabel: true }],
	['radio', { component: RadioControl, group: true }],
	['image_choice', { component: RadioControl, group: true }],
	['select', { component: SelectControl }],
	['array', { component: ListControl }],
	['color', { component: ColorControl }],
	['relative_date_selector', { component: RelativeDateControl, group: true }],
	['image', { component: ImageControl, group: true }],
	['preset', { component: PresetControl, group: true }],
	['info', { component: InfoControl, ownsLabel: true }],
	// WooCommerce Subscriptions' web cron address (StoreSettings lets the type through when it is active).
	['wcs_external_trigger_url', { component: CopyUrlControl, display: true }],
]);

/**
 * The control of a field type, or undefined when the panel has none (the field then links to the
 * classic screen). The PHP side lists the same types in `StoreSettings::DRAWN_TYPES` for the store's settings.
 */
export function settingsControl(type: string): SettingsControl | undefined {
	return controls.get(type);
}

/**
 * Teach the form a field type an extension adds to its settings (`type => 'my_picker'`). The PHP
 * side must also let the type through, with the `flexify-dashboard/woocommerce/settings-drawn-types`
 * filter, or the field keeps linking to the classic screen.
 *
 * @param type The field type, as in the extension's settings array.
 * @param control Its component, which receives `field` and `v-model`.
 */
export function registerSettingsControl(type: string, control: SettingsControl): void {
	controls.set(type, control);
}
