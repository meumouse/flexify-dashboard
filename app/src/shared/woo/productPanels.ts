import { sameValue, schemaFields, type SettingsGroup, type SettingsValues } from '@/shared/settings/schema';

/**
 * The tabs extensions add to WooCommerce's "Product data" box, as the product editor draws them.
 *
 * An extension describes its panel to the PHP side (`flexify-dashboard/woocommerce/product-data-panels`),
 * which prints the panels with the store data and sends their values with each product, in
 * `flexify_product_data`. The rules below are what the editor does with both: which panels a product
 * type shows, what the form starts with, and what goes back.
 */

/** A message an extension shows above its fields: why some are disabled, what is off in the store. */
export interface ProductDataPanelNotice {
	tone: 'info' | 'warning' | 'error' | 'success';
	message: string;
	/** `new_tab` for a page that would take the person away from unsaved changes. */
	link: { url: string; label: string; new_tab: boolean } | null;
}

/** A group of a panel, which may belong to only some of the product types the panel shows for. */
export interface ProductDataPanelGroup extends SettingsGroup {
	/** Product types the group is limited to; empty or absent for every type of the panel. */
	show?: string[];
}

/** One extension's panel: its tab's title, the types it shows for, and groups of settings fields. */
export interface ProductDataPanel {
	/** The key of the product data tab. */
	id: string;
	title: string;
	/** Product types the panel is limited to (`show_if_*` on the tab); empty for every type. */
	show: string[];
	/** Product types the panel is kept out of (`hide_if_*` on the tab). */
	hide: string[];
	/** How many columns the fields take where the card is wide enough; one when absent. */
	columns?: 1 | 2;
	notices: ProductDataPanelNotice[];
	/** Each field's `id` is the product meta key; its `value` is what a new product starts with. */
	groups: ProductDataPanelGroup[];
}

/** Values of every panel, by panel and field. */
export type PanelValues = Record<string, SettingsValues>;

/** Whether a panel applies to a product type, as WooCommerce shows and hides its tab. */
export function panelShowsFor(panel: ProductDataPanel, type: string): boolean {
	if (panel.hide.includes(type)) {
		return false;
	}

	return panel.show.length === 0 || panel.show.includes(type);
}

/** Whether a group of a panel applies to a product type. */
export function groupShowsFor(group: ProductDataPanelGroup, type: string): boolean {
	return !group.show?.length || group.show.includes(type);
}

/**
 * What the panels start with: the stored values of the product where it has them, each field's own
 * value (a new product's) where it does not.
 *
 * @param panels The panels of the store.
 * @param stored `flexify_product_data` of the product, if there is one.
 */
export function panelValues(panels: ProductDataPanel[], stored?: Record<string, Record<string, unknown>> | null): PanelValues {
	return Object.fromEntries(
		panels.map((panel) => [panel.id, Object.fromEntries(schemaFields(panel).map((field) => [field.id, stored?.[panel.id] && field.id in stored[panel.id] ? stored[panel.id][field.id] : field.value]))]),
	);
}

/**
 * The meta keys the panels own. The custom fields list leaves them out: the same value editable in
 * two places would be saved twice, and the second write wins.
 */
export function panelMetaKeys(panels: ProductDataPanel[]): Set<string> {
	return new Set(panels.flatMap((panel) => schemaFields(panel).map((field) => field.id)));
}

/**
 * The values to send: only the fields that changed and can be saved (drawn, not disabled), so a
 * panel left alone is not written over, nor a value someone else changed meanwhile. Null when
 * nothing changed.
 *
 * @param panels The panels of the store.
 * @param start Where the form started.
 * @param current The form now.
 */
export function panelsPayload(panels: ProductDataPanel[], start: PanelValues, current: PanelValues): PanelValues | null {
	const payload: PanelValues = {};

	for (const panel of panels) {
		for (const field of schemaFields(panel)) {
			const value = current[panel.id]?.[field.id];

			if (!field.drawn || field.disabled || sameValue(start[panel.id]?.[field.id], value)) {
				continue;
			}

			payload[panel.id] = { ...payload[panel.id], [field.id]: value };
		}
	}

	return Object.keys(payload).length ? payload : null;
}
