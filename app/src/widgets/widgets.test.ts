import { describe, expect, it } from 'vitest';
import { applyStoredLayout, clampWidth, type DashboardCard } from '@/shared/dashboard/layout';
import { currencyOf, formatValue, isOk, listAt, valueAt } from './paths';

describe('declarative widget values', () => {
	const answer = { totals: { revenue: 1234.5, rate: 12.345 }, items: [{ name: 'Camiseta', sold: 3 }], currency: 'BRL' };

	it('are read by dot paths, and a path that leads nowhere gives nothing', () => {
		expect(valueAt(answer, 'totals.revenue')).toBe(1234.5);
		expect(valueAt(answer, 'items.0.name')).toBe('Camiseta');
		expect(valueAt(answer, 'totals.missing.deeper')).toBeUndefined();
		expect(valueAt(answer, '')).toBe(answer);
		expect(listAt(answer, 'items')).toHaveLength(1);
		expect(listAt(answer, 'totals')).toEqual([]);
	});

	it('are written out by format, with a dash for a missing value', () => {
		// Intl separates the symbol with a no-break space.
		expect(formatValue(1234.5, 'money', 'BRL', 'pt-BR')).toMatch(/^R\$\s1\.234,50$/);
		expect(formatValue(12.345, 'percent', 'USD', 'en-US')).toBe('12.3%');
		expect(formatValue(1500, 'number', 'USD', 'en-US')).toBe('1,500');
		expect(formatValue(undefined, 'money')).toBe('—');
		expect(formatValue('ok')).toBe('ok');
	});

	it('map over lists with *, for the labels and series of a chart', () => {
		const series = { days: [{ date: '2026-12-01', recovered: 3 }, { date: '2026-12-02', recovered: 5 }] };

		expect(valueAt(series, 'days.*.date')).toEqual(['2026-12-01', '2026-12-02']);
		expect(listAt(series, 'days.*.recovered')).toEqual([3, 5]);
	});

	it('write amounts in cents and fractions the way they read', () => {
		expect(formatValue(4990, 'money-cents', 'BRL', 'pt-BR')).toMatch(/^R\$\s49,90$/);
		expect(formatValue(0.1234, 'ratio', 'USD', 'en-US')).toBe('12.3%');
	});

	it('pass a health check on a true flag or a word that means fine, and flag anything else', () => {
		expect([true, 'ok', 'success', 'connected'].map(isOk)).toEqual([true, true, true, true]);
		expect([false, 'warning', 'error', 'unknown', undefined].map(isOk)).toEqual([false, false, false, false, false]);
	});

	it('take their currency from the widget or from the answer', () => {
		expect(currencyOf('EUR', answer)).toBe('EUR');
		expect(currencyOf('@currency', answer)).toBe('BRL');
		expect(currencyOf(undefined, answer)).toBe('USD');
	});
});

describe('dashboard layout', () => {
	const card = (id: string, width = 4): DashboardCard => ({ metadata: { id, title: id, width, mobileWidth: 12 } });

	it('applies the saved order and widths, and keeps new cards at the end', () => {
		const result = applyStoredLayout({ overview: [card('a'), card('b'), card('c')] }, { categories: { overview: { order: ['c', 'a'], widths: { a: 8 } } } });

		expect(result.overview?.map((entry) => [entry.metadata.id, entry.metadata.width])).toEqual([
			['c', 4],
			['a', 8],
			['b', 4],
		]);
	});

	it('keeps widths on the twelve-column grid', () => {
		expect(clampWidth(20)).toBe(12);
		expect(clampWidth(1)).toBe(3);
		expect(clampWidth('six', 4)).toBe(4);
	});
});
