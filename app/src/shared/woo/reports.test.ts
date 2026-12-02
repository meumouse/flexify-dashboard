import { describe, expect, it } from 'vitest';
import { reportCsv, reportDefinitions, valueAt } from './reports';

const reports = reportDefinitions((text) => text);

describe('report definitions', () => {
	it('gives every report totals and columns, with unique keys', () => {
		expect(new Set(reports.map((report) => report.key)).size).toBe(reports.length);

		for (const report of reports) {
			expect(report.metrics.length, report.key).toBeGreaterThan(0);
			expect(report.columns.length, report.key).toBeGreaterThan(0);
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
