import { describe, expect, it } from 'vitest';
import { dateFieldPattern, formatDateField, isDayAllowed, parseDateField, parseIsoDate, parseTimeField } from './calendar';

describe('parseIsoDate', () => {
	it('reads a day as a local midnight', () => {
		const date = parseIsoDate('2026-11-05');

		expect([date?.getFullYear(), date?.getMonth(), date?.getDate(), date?.getHours()]).toEqual([2026, 10, 5, 0]);
	});

	it('refuses what is not a day, and a day that does not exist', () => {
		expect(parseIsoDate('')).toBeNull();
		expect(parseIsoDate('2026-11-05T10:00')).toBeNull();
		expect(parseIsoDate('2026-02-30')).toBeNull();
	});
});

describe('a date typed in a field', () => {
	it('is written and read in the order of the locale', () => {
		expect(formatDateField('2026-11-05', 'pt-BR')).toBe('05/11/2026');
		expect(formatDateField('2026-11-05', 'en-US')).toBe('11/05/2026');
		expect(parseDateField('05/11/2026', 'pt-BR')).toBe('2026-11-05');
		expect(parseDateField('11/05/2026', 'en-US')).toBe('2026-11-05');
		expect(dateFieldPattern('pt-BR')).toBe('dd/mm/yyyy');
	});

	it('takes any separator, single digits and a two-digit year', () => {
		expect(parseDateField('5.11.26', 'pt-BR')).toBe('2026-11-05');
		expect(parseDateField('5 11 2026', 'pt-BR')).toBe('2026-11-05');
	});

	it('is refused when it is not a day that exists', () => {
		expect(parseDateField('31/02/2026', 'pt-BR')).toBeNull();
		expect(parseDateField('05/11', 'pt-BR')).toBeNull();
		expect(parseDateField('soon', 'pt-BR')).toBeNull();
	});

	it('is empty for no day', () => {
		expect(formatDateField('', 'pt-BR')).toBe('');
	});
});

describe('parseTimeField', () => {
	it('reads the ways a time is typed', () => {
		expect(parseTimeField('14:30')).toBe('14:30');
		expect(parseTimeField('1430')).toBe('14:30');
		expect(parseTimeField('9')).toBe('09:00');
		expect(parseTimeField('9h05')).toBe('09:05');
	});

	it('refuses what is not a time of day', () => {
		expect(parseTimeField('25:00')).toBeNull();
		expect(parseTimeField('10:75')).toBeNull();
		expect(parseTimeField('noon')).toBeNull();
	});
});

describe('isDayAllowed', () => {
	it('includes both bounds, and a missing bound does not limit', () => {
		expect(isDayAllowed('2026-11-05', '2026-11-05', '2026-11-05')).toBe(true);
		expect(isDayAllowed('2026-11-04', '2026-11-05')).toBe(false);
		expect(isDayAllowed('2026-11-06', undefined, '2026-11-05')).toBe(false);
		expect(isDayAllowed('1999-01-01')).toBe(true);
	});
});
