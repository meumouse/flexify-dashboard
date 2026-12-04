import type { SettingsField, SettingsValues } from '@/shared/settings/schema';
import type { ProductDataPanelNotice } from './productPanels';

/**
 * The boxes extensions add to WooCommerce's order screen, as the order details draw them.
 *
 * An extension describes its box to the PHP side (`flexify-dashboard/woocommerce/order-panels`), which
 * checks it and sends the panels of an order in its context (`orders/{id}/context`). The panel's
 * buttons call the extension's own REST routes; nothing of its markup or script is used.
 */

/** A REST call of the site's API that an action makes. */
export interface OrderPanelRequest {
	/** e.g. `wc-inter/v1`. */
	namespace: string;
	route: string;
	method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
	body: Record<string, unknown>;
}

/** A value asked before an action runs (the amount to capture), sent in the body under `name`. */
export interface OrderPanelPrompt {
	name: string;
	label: string;
	type: 'text' | 'number';
	description: string;
	required: boolean;
}

/** A button of a panel: a link (`url`) or a request. */
export interface OrderPanelAction {
	id: string;
	label: string;
	/** A kit icon name, or empty. */
	icon: string;
	variant: 'primary' | 'outline' | 'danger';
	url: string;
	new_tab: boolean;
	request: OrderPanelRequest | null;
	/** A question to agree to before the request, or empty. */
	confirm: string;
	prompt: OrderPanelPrompt | null;
}

/** One entry of a panel's list (a tracking code, a saved address). */
export interface OrderPanelItem {
	id: string;
	title: string;
	description: string;
	meta: string;
	url: string;
	actions: OrderPanelAction[];
}

/** An extension's box, checked by the PHP side. Every list may be empty. */
export interface OrderPanel {
	id: string;
	title: string;
	priority: number;
	description: string;
	/** Shown when the panel has nothing else to show. */
	empty: string;
	badges: { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }[];
	stats: { label: string; value: string }[];
	rows: { label: string; value: string; url: string; copy: boolean }[];
	notices: ProductDataPanelNotice[];
	items: OrderPanelItem[];
	actions: OrderPanelAction[];
	/** Fields drawn by the settings form; `submit` sends their values by field id. */
	form: { label: string; fields: SettingsField[]; submit: OrderPanelAction } | null;
}

/** Whether a panel has anything to draw besides its title. */
export function panelHasContent(panel: OrderPanel): boolean {
	return Boolean(panel.description || panel.badges.length || panel.stats.length || panel.rows.length || panel.notices.length || panel.items.length || panel.actions.length || panel.form);
}

/**
 * What an action's request sends: the body the extension declared, the form's values and the
 * prompted value. A checkbox goes as `yes`/`no`, as the classic boxes post it.
 *
 * @param request The action's request.
 * @param values The form's values, by field id.
 * @param prompt The prompt and what was typed in it.
 */
export function requestBody(request: OrderPanelRequest, values: SettingsValues = {}, prompt?: { name: string; value: string }): Record<string, unknown> {
	const body: Record<string, unknown> = { ...request.body };

	for (const [key, value] of Object.entries(values)) {
		body[key] = typeof value === 'boolean' ? (value ? 'yes' : 'no') : value;
	}

	if (prompt) {
		body[prompt.name] = prompt.value;
	}

	return body;
}
