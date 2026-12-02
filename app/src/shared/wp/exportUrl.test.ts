import { describe, expect, it } from 'vitest';
import { exportUrl, isRangeInverted } from './exportUrl';

const base = 'https://site.test/wp-admin/export.php';
const params = (url: string) => Object.fromEntries(new URL(url).searchParams);

describe('exportUrl', () => {
	it('asks for everything with only the content', () => {
		expect(params(exportUrl(base, { content: 'all' }))).toEqual({ download: 'true', content: 'all' });
	});

	it('sends every post filter, zero standing for "all"', () => {
		expect(params(exportUrl(base, { content: 'posts', author: '3', start: '2026-01' }))).toEqual({
			download: 'true',
			content: 'posts',
			cat: '0',
			post_author: '3',
			post_status: '0',
			post_start_date: '2026-01',
			post_end_date: '0',
		});
	});

	it('uses the page and attachment parameter names', () => {
		expect(params(exportUrl(base, { content: 'pages', status: 'draft' }))).toMatchObject({ page_author: '0', page_status: 'draft', page_start_date: '0' });
		expect(params(exportUrl(base, { content: 'attachment', end: '2026-02' }))).toEqual({ download: 'true', content: 'attachment', attachment_start_date: '0', attachment_end_date: '2026-02' });
	});

	it('sends no filters for a custom post type', () => {
		expect(params(exportUrl(base, { content: 'product', author: '3' }))).toEqual({ download: 'true', content: 'product' });
	});
});

describe('isRangeInverted', () => {
	it('only objects to an end before the start', () => {
		expect(isRangeInverted('2026-03', '2026-01')).toBe(true);
		expect(isRangeInverted('2026-01', '2026-01')).toBe(false);
		expect(isRangeInverted('2026-01', '')).toBe(false);
		expect(isRangeInverted('', '2026-01')).toBe(false);
	});
});
