import { describe, expect, it } from 'vitest';
import { compareRange, intervalFor, percentChange, presetRange, rangeDays, rangeParams } from './reportPeriods';

// Wednesday, 2 December 2026.
const now = new Date(2026, 11, 2, 15, 30);

describe('report periods', () => {
	it('covers the days of each preset, running periods ending today', () => {
		expect(presetRange('today', now)).toEqual({ from: '2026-12-02', to: '2026-12-02' });
		expect(presetRange('yesterday', now)).toEqual({ from: '2026-12-01', to: '2026-12-01' });
		expect(presetRange('week', now)).toEqual({ from: '2026-11-30', to: '2026-12-02' });
		expect(presetRange('last_week', now)).toEqual({ from: '2026-11-23', to: '2026-11-29' });
		expect(presetRange('month', now)).toEqual({ from: '2026-12-01', to: '2026-12-02' });
		expect(presetRange('last_month', now)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
		expect(presetRange('quarter', now)).toEqual({ from: '2026-10-01', to: '2026-12-02' });
		expect(presetRange('last_quarter', now)).toEqual({ from: '2026-07-01', to: '2026-09-30' });
		expect(presetRange('year', now)).toEqual({ from: '2026-01-01', to: '2026-12-02' });
		expect(presetRange('last_year', now)).toEqual({ from: '2025-01-01', to: '2025-12-31' });
	});

	it('starts the week on the day the store says', () => {
		expect(presetRange('week', now, 0)).toEqual({ from: '2026-11-29', to: '2026-12-02' });
	});

	it('compares with the days right before, or the same days a year earlier', () => {
		const range = { from: '2026-11-01', to: '2026-11-30' };

		expect(rangeDays(range)).toBe(30);
		expect(compareRange(range, 'previous_period')).toEqual({ from: '2026-10-02', to: '2026-10-31' });
		expect(compareRange(range, 'previous_year')).toEqual({ from: '2025-11-01', to: '2025-11-30' });
	});

	it('groups the chart by a sensible interval', () => {
		expect(intervalFor({ from: '2026-12-02', to: '2026-12-02' })).toBe('hour');
		expect(intervalFor({ from: '2026-11-01', to: '2026-11-30' })).toBe('day');
		expect(intervalFor({ from: '2026-01-01', to: '2026-12-02' })).toBe('week');
		expect(intervalFor({ from: '2024-01-01', to: '2026-12-02' })).toBe('month');
	});

	it('asks for whole days and measures the change', () => {
		expect(rangeParams({ from: '2026-11-01', to: '2026-11-30' })).toEqual({ after: '2026-11-01T00:00:00', before: '2026-11-30T23:59:59' });
		expect(percentChange(150, 100)).toBe(50);
		expect(percentChange(5, 0)).toBeNull();
		expect(percentChange(0, 0)).toBe(0);
	});
});
