/**
 * A dashboard widget described as data, by PHP, through the `flexify_dashboard/widgets` filter
 * (`Widgets\Registry`). The plugin that registers it ships no JavaScript: the panel fetches the route
 * and the kit draws the answer with one of the renderers below.
 *
 * Values are read from the answer by dot paths (`totals.revenue`, `items.0.name`); see `paths.ts`.
 */

/** How a value is written out. */
/**
 * How a value is written out. `money-cents` is an amount in minor units (4990 → R$ 49,90);
 * `ratio` is a fraction written as a percentage (0.1234 → 12.3%).
 */
export type WidgetFormat = 'number' | 'money' | 'money-cents' | 'percent' | 'ratio' | 'text' | 'date';

/** One figure: where it is in the answer and how to write it. */
export type WidgetValue = {
	label: string;
	path: string;
	format?: WidgetFormat;
	/** Path of a percentage change to show beside the figure. */
	trend_path?: string;
};

/** A button under a widget. With `request` it calls the route; otherwise it opens `url`. */
export type WidgetAction = {
	id: string;
	label: string;
	url: string;
	new_tab: boolean;
	request: { namespace: string; route: string; method: 'POST' | 'PUT' | 'PATCH' | 'DELETE' } | null;
	/** Asked before the request, when not empty. */
	confirm: string;
};

export type WidgetDefinition = {
	id: string;
	title: string;
	category: string;
	/** Columns of twelve on the desktop grid. */
	width: number;
	/** The plugin it belongs to, e.g. `sellback/sellback.php`. */
	plugin?: string;
	source: {
		/** REST namespace, e.g. `sellback/v1`. */
		namespace: string;
		/** Route inside the namespace, e.g. `admin/analytics/summary`. */
		route: string;
		/** Fixed query parameters. */
		params?: Record<string, string>;
		/** Names of the query parameters that take the dashboard period, when the route accepts one. */
		period?: { from: string; to: string };
	};
	/** Currency of `money` values: an ISO code, or a path in the answer prefixed with `@`. */
	currency?: string;
	link?: { label: string; url: string };
	/** Buttons under the widget: a link, or a call to a REST route that may answer `{ message }`. */
	actions?: WidgetAction[];
} & (
	| { renderer: 'kpis'; fields: { items: WidgetValue[] } }
	| { renderer: 'facts'; fields: { items: WidgetValue[] } }
	| { renderer: 'list'; fields: { items: string; title: string; meta?: string; value?: string; value_format?: WidgetFormat; url?: string; limit?: number } }
	| { renderer: 'series'; fields: { labels: string; series: { name: string; path: string }[]; chart?: 'area' | 'bar'; format?: WidgetFormat } }
	| { renderer: 'donut'; fields: { items: string; label: string; value: string; format?: WidgetFormat } }
	| { renderer: 'checklist'; fields: { items: string; label: string; ok: string; hint?: string } }
);

export type WidgetRenderer = WidgetDefinition['renderer'];
