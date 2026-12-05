import { describe, expect, it } from 'vitest';
import { extendReport, reportCsv, reportDefinitions, valueAt } from './reports';

const reports = reportDefinitions((text) => text);

describe('report definitions', () => {
	it('gives every report totals and columns, with unique keys', () => {
		expect(new Set(reports.map((report) => report.key)).size).toBe(reports.length);

		for (const report of reports) {
			expect(report.metrics.length, report.key).toBeGreaterThan(0);
			expect(report.columns.length, report.key).toBeGreaterThan(0);
		}
	});

	it('reads totals only from a stats route WooCommerce registers', () => {
		// `wc-analytics` has no `reports/categories/stats`: asking for it answers 404 and the screen shows the error.
		const withStats = ['revenue', 'orders', 'products', 'variations', 'coupons', 'taxes', 'downloads'];

		for (const report of reports) {
			expect(withStats, report.key).toContain(report.statsEndpoint ?? report.endpoint);
		}
	});

	it('sorts only by keys a column declares', () => {
		for (const report of reports.filter((item) => item.orderby)) {
			expect(report.columns.some((column) => column.orderby === report.orderby), report.key).toBe(true);
		}
	});
});

describe('report values', () => {
	it('reads a dot path, and nothing when the path is not there', () => {
		const row = { items_sold: 3, extended_info: { name: 'Camiseta' } };

		expect(valueAt(row, 'extended_info.name')).toBe('Camiseta');
		expect(valueAt(row, 'extended_info.sku')).toBeUndefined();
		expect(valueAt(null, 'items_sold')).toBeUndefined();
	});

	it('writes the table as CSV, quoting what needs it', () => {
		const columns = [
			{ key: 'extended_info.name', label: 'Product', format: 'text' as const },
			{ key: 'net_revenue', label: 'Net sales', format: 'currency' as const },
		];
		const csv = reportCsv(columns, [{ extended_info: { name: 'Kit, "azul"' }, net_revenue: 10 }], (value, kind) => (kind === 'currency' ? `R$ ${value}` : String(value ?? '')));

		expect(csv.split('\n')).toEqual(['Product,Net sales', '"Kit, ""azul""",R$ 10']);
	});
});

describe('extendReport', () => {
	const report = reportDefinitions((text) => text)[0]!;

	it('adds the totals and the columns an extension declared, after the own ones', () => {
		const extended = extendReport(report, {
			metrics: [{ key: 'erp_fees', label: 'ERP fees', format: 'currency' }],
			columns: [{ key: 'subtotals.erp_fees', label: 'ERP fees', format: 'currency' }, { key: 'extended_info.channel', label: 'Channel', format: 'odd' }],
		});

		expect(extended.metrics.at(-1)).toEqual({ key: 'erp_fees', label: 'ERP fees', format: 'currency' });
		expect(extended.columns.slice(-2)).toEqual([
			{ key: 'subtotals.erp_fees', label: 'ERP fees', format: 'currency' },
			{ key: 'extended_info.channel', label: 'Channel', format: 'text' },
		]);
		expect(extended.columns.length).toBe(report.columns.length + 2);
	});

	it('leaves out what has no key or label, and what the report already has', () => {
		const extended = extendReport(report, { metrics: [{ key: report.metrics[0]!.key, label: 'Again', format: 'number' }, { label: 'No key' }, null], columns: 'nope' });

		expect(extended).toBe(report);
		expect(extendReport(report, null)).toBe(report);
	});
});
