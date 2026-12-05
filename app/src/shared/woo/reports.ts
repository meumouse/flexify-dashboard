/**
 * The Analytics reports as data: what each one reads from `wc-analytics`, the totals it shows above
 * the chart, and the columns of its table. The report screen is one component that draws any of
 * them; a report is added here, not by another screen.
 */

/** How a value is written. */
export type ReportFormat = 'currency' | 'number' | 'date' | 'text' | 'percent';

export interface ReportMetric {
	key: string;
	label: string;
	format: ReportFormat;
	/** A rise is bad news (refunds, discounts). */
	inverse?: boolean;
}

export interface ReportColumn {
	/** Dot path into a row: `extended_info.name`. */
	key: string;
	label: string;
	format: ReportFormat;
	/** Sort key the route accepts, when the column can sort. */
	orderby?: string;
	/** Left out of the phone cards. */
	hideOnMobile?: boolean;
}

export interface ReportDefinition {
	key: string;
	label: string;
	/** `reports/{endpoint}` for the table and `reports/{endpoint}/stats` for totals and chart. */
	endpoint: string;
	/** The report whose `/stats` gives totals and chart, when this one has no stats route of its own. */
	statsEndpoint?: string;
	metrics: ReportMetric[];
	/** The table: rows of the report route, or the chart's intervals when `fromIntervals`. */
	columns: ReportColumn[];
	fromIntervals?: boolean;
	/** Default sort of the table. */
	orderby?: string;
	extended?: boolean;
}

/**
 * The reports, with labels given by the caller so this file stays free of the i18n runtime.
 *
 * @param t The translation function.
 */
export function reportDefinitions(t: (text: string) => string): ReportDefinition[] {
	return [
		{
			key: 'revenue',
			label: t('Revenue'),
			endpoint: 'revenue',
			fromIntervals: true,
			metrics: [
				{ key: 'gross_sales', label: t('Gross sales'), format: 'currency' },
				{ key: 'refunds', label: t('Returns'), format: 'currency', inverse: true },
				{ key: 'coupons', label: t('Coupons'), format: 'currency', inverse: true },
				{ key: 'net_revenue', label: t('Net sales'), format: 'currency' },
				{ key: 'taxes', label: t('Taxes'), format: 'currency' },
				{ key: 'shipping', label: t('Shipping'), format: 'currency' },
				{ key: 'total_sales', label: t('Total sales'), format: 'currency' },
			],
			columns: [
				{ key: 'date_start', label: t('Date'), format: 'date' },
				{ key: 'subtotals.orders_count', label: t('Orders'), format: 'number' },
				{ key: 'subtotals.gross_sales', label: t('Gross sales'), format: 'currency', hideOnMobile: true },
				{ key: 'subtotals.refunds', label: t('Returns'), format: 'currency', hideOnMobile: true },
				{ key: 'subtotals.coupons', label: t('Coupons'), format: 'currency', hideOnMobile: true },
				{ key: 'subtotals.net_revenue', label: t('Net sales'), format: 'currency' },
				{ key: 'subtotals.total_sales', label: t('Total sales'), format: 'currency', hideOnMobile: true },
			],
		},
		{
			key: 'orders',
			label: t('Orders'),
			endpoint: 'orders',
			extended: true,
			orderby: 'date',
			metrics: [
				{ key: 'orders_count', label: t('Orders'), format: 'number' },
				{ key: 'net_revenue', label: t('Net sales'), format: 'currency' },
				{ key: 'avg_order_value', label: t('Average order value'), format: 'currency' },
				{ key: 'avg_items_per_order', label: t('Average items per order'), format: 'number' },
			],
			columns: [
				{ key: 'date', label: t('Date'), format: 'date', orderby: 'date' },
				{ key: 'order_number', label: t('Order'), format: 'text' },
				{ key: 'status', label: t('Status'), format: 'text', hideOnMobile: true },
				{ key: 'extended_info.customer.first_name', label: t('Customer'), format: 'text', hideOnMobile: true },
				{ key: 'num_items_sold', label: t('Items sold'), format: 'number', orderby: 'num_items_sold' },
				{ key: 'net_total', label: t('Net sales'), format: 'currency', orderby: 'net_total' },
			],
		},
		{
			key: 'products',
			label: t('Products'),
			endpoint: 'products',
			extended: true,
			orderby: 'items_sold',
			metrics: [
				{ key: 'items_sold', label: t('Items sold'), format: 'number' },
				{ key: 'net_revenue', label: t('Net sales'), format: 'currency' },
				{ key: 'orders_count', label: t('Orders'), format: 'number' },
			],
			columns: [
				{ key: 'extended_info.name', label: t('Product'), format: 'text', orderby: 'product_name' },
				{ key: 'extended_info.sku', label: t('SKU'), format: 'text', hideOnMobile: true, orderby: 'sku' },
				{ key: 'items_sold', label: t('Items sold'), format: 'number', orderby: 'items_sold' },
				{ key: 'net_revenue', label: t('Net sales'), format: 'currency', orderby: 'net_revenue' },
				{ key: 'orders_count', label: t('Orders'), format: 'number', orderby: 'orders_count', hideOnMobile: true },
				{ key: 'extended_info.stock_quantity', label: t('Stock'), format: 'number', hideOnMobile: true },
			],
		},
		{
			key: 'variations',
			label: t('Variations'),
			endpoint: 'variations',
			extended: true,
			orderby: 'items_sold',
			metrics: [
				{ key: 'items_sold', label: t('Items sold'), format: 'number' },
				{ key: 'net_revenue', label: t('Net sales'), format: 'currency' },
				{ key: 'orders_count', label: t('Orders'), format: 'number' },
			],
			columns: [
				{ key: 'extended_info.name', label: t('Variation'), format: 'text' },
				{ key: 'extended_info.sku', label: t('SKU'), format: 'text', hideOnMobile: true, orderby: 'sku' },
				{ key: 'items_sold', label: t('Items sold'), format: 'number', orderby: 'items_sold' },
				{ key: 'net_revenue', label: t('Net sales'), format: 'currency', orderby: 'net_revenue' },
				{ key: 'orders_count', label: t('Orders'), format: 'number', orderby: 'orders_count', hideOnMobile: true },
			],
		},
		{
			key: 'categories',
			label: t('Categories'),
			endpoint: 'categories',
			// WooCommerce has no `reports/categories/stats`: its own Categories report reads the products' totals.
			statsEndpoint: 'products',
			extended: true,
			orderby: 'items_sold',
			metrics: [
				{ key: 'items_sold', label: t('Items sold'), format: 'number' },
				{ key: 'net_revenue', label: t('Net sales'), format: 'currency' },
				{ key: 'orders_count', label: t('Orders'), format: 'number' },
			],
			columns: [
				{ key: 'extended_info.name', label: t('Category'), format: 'text', orderby: 'category' },
				{ key: 'items_sold', label: t('Items sold'), format: 'number', orderby: 'items_sold' },
				{ key: 'net_revenue', label: t('Net sales'), format: 'currency', orderby: 'net_revenue' },
				{ key: 'products_count', label: t('Products'), format: 'number', hideOnMobile: true },
				{ key: 'orders_count', label: t('Orders'), format: 'number', orderby: 'orders_count', hideOnMobile: true },
			],
		},
		{
			key: 'coupons',
			label: t('Coupons'),
			endpoint: 'coupons',
			extended: true,
			orderby: 'orders_count',
			metrics: [
				{ key: 'orders_count', label: t('Discounted orders'), format: 'number' },
				{ key: 'amount', label: t('Amount'), format: 'currency', inverse: true },
			],
			columns: [
				{ key: 'extended_info.code', label: t('Coupon code'), format: 'text', orderby: 'code' },
				{ key: 'orders_count', label: t('Orders'), format: 'number', orderby: 'orders_count' },
				{ key: 'amount', label: t('Amount discounted'), format: 'currency', orderby: 'amount' },
				{ key: 'extended_info.date_created', label: t('Created'), format: 'date', hideOnMobile: true },
				{ key: 'extended_info.date_expires', label: t('Expires'), format: 'date', hideOnMobile: true },
			],
		},
		{
			key: 'taxes',
			label: t('Taxes'),
			endpoint: 'taxes',
			orderby: 'tax_code',
			metrics: [
				{ key: 'total_tax', label: t('Total tax'), format: 'currency' },
				{ key: 'order_tax', label: t('Order tax'), format: 'currency' },
				{ key: 'shipping_tax', label: t('Shipping tax'), format: 'currency' },
				{ key: 'orders_count', label: t('Orders'), format: 'number' },
			],
			columns: [
				{ key: 'name', label: t('Tax code'), format: 'text', orderby: 'tax_code' },
				{ key: 'tax_rate', label: t('Rate'), format: 'percent', orderby: 'rate' },
				{ key: 'total_tax', label: t('Total tax'), format: 'currency', orderby: 'total_tax' },
				{ key: 'order_tax', label: t('Order tax'), format: 'currency', orderby: 'order_tax', hideOnMobile: true },
				{ key: 'shipping_tax', label: t('Shipping tax'), format: 'currency', orderby: 'shipping_tax', hideOnMobile: true },
				{ key: 'orders_count', label: t('Orders'), format: 'number', orderby: 'orders_count', hideOnMobile: true },
			],
		},
		{
			key: 'downloads',
			label: t('Downloads'),
			endpoint: 'downloads',
			extended: true,
			orderby: 'date',
			metrics: [{ key: 'download_count', label: t('Downloads'), format: 'number' }],
			columns: [
				{ key: 'date', label: t('Date'), format: 'date', orderby: 'date' },
				{ key: 'extended_info.product_name', label: t('Product'), format: 'text' },
				{ key: 'file_name', label: t('File'), format: 'text', hideOnMobile: true },
				{ key: 'order_number', label: t('Order'), format: 'text', hideOnMobile: true },
				{ key: 'username', label: t('User'), format: 'text', hideOnMobile: true },
			],
		},
	];
}

/** What an extension adds to a report: totals above the chart and columns of the table. */
export interface ReportExtension {
	metrics?: unknown;
	columns?: unknown;
}

const FORMATS: ReportFormat[] = ['currency', 'number', 'date', 'text', 'percent'];

/** The entries of a list an extension declared that are usable: a key and a label, a known format, a key not taken yet. */
function usable<T extends { key: string; label: string; format: ReportFormat }>(declared: unknown, taken: string[]): T[] {
	const seen = new Set(taken);

	return (Array.isArray(declared) ? declared : []).flatMap((entry: unknown) => {
		const item = entry as Partial<T> | null;

		if (!item || typeof item.key !== 'string' || !item.key || typeof item.label !== 'string' || !item.label || seen.has(item.key)) {
			return [];
		}

		seen.add(item.key);

		return [{ ...item, format: FORMATS.includes(item.format as ReportFormat) ? item.format : 'text' } as T];
	});
}

/**
 * A report with what an extension adds to it: totals and columns, after the report's own.
 *
 * The values come from the same `wc-analytics` answer the report reads: the extension puts them
 * there with WooCommerce's own filters (`woocommerce_rest_prepare_report_*`,
 * `woocommerce_analytics_*_select_query`), and names here where they are and how they are written.
 * An entry without a key or a label, or with a key the report already has, is left out.
 *
 * @param report The report.
 * @param extension What the extension declared: `metrics` and `columns`, as in `ReportDefinition`.
 */
export function extendReport(report: ReportDefinition, extension?: ReportExtension | null): ReportDefinition {
	if (!extension || typeof extension !== 'object') {
		return report;
	}

	const metrics = usable<ReportMetric>(extension.metrics, report.metrics.map((metric) => metric.key));
	const columns = usable<ReportColumn>(extension.columns, report.columns.map((column) => column.key));

	return metrics.length || columns.length ? { ...report, metrics: [...report.metrics, ...metrics], columns: [...report.columns, ...columns] } : report;
}

/** A value at a dot path of a row (`extended_info.name`), or undefined. */
export function valueAt(row: unknown, path: string): unknown {
	return path.split('.').reduce<unknown>((value, key) => (value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined), row);
}

/**
 * The rows of a report as CSV, with the columns as headers, values written as the screen writes them.
 *
 * @param columns The report columns.
 * @param rows The rows.
 * @param format Writes a value in a format.
 */
export function reportCsv(columns: ReportColumn[], rows: unknown[], format: (value: unknown, kind: ReportFormat) => string): string {
	const cell = (text: string) => (/[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);
	const lines = rows.map((row) => columns.map((column) => cell(format(valueAt(row, column.key), column.format))).join(','));

	return [columns.map((column) => cell(column.label)).join(','), ...lines].join('\n');
}
