import { describe, expect, it } from 'vitest';
import { diffLines, hasChanges } from './textDiff';

const show = (before: string, after: string) => diffLines(before, after).map((line) => `${{ same: ' ', added: '+', removed: '-' }[line.type]}${line.text}`);

describe('diffLines', () => {
	it('finds nothing between equal texts', () => {
		expect(show('a\nb', 'a\nb')).toEqual([' a', ' b']);
		expect(hasChanges(diffLines('a\nb', 'a\nb'))).toBe(false);
	});

	it('marks a changed line as the old one removed and the new one added, in place', () => {
		expect(show('one\ntwo\nthree', 'one\n2\nthree')).toEqual([' one', '-two', '+2', ' three']);
	});

	it('marks lines added at the end and removed from the start', () => {
		expect(show('a', 'a\nb')).toEqual([' a', '+b']);
		expect(show('a\nb', 'b')).toEqual(['-a', ' b']);
	});

	it('treats an empty text as no lines, not one empty line', () => {
		expect(show('', 'a')).toEqual(['+a']);
		expect(show('a', '')).toEqual(['-a']);
		expect(show('', '')).toEqual([]);
	});

	it('reads Windows line endings as line breaks', () => {
		expect(show('a\r\nb', 'a\nb')).toEqual([' a', ' b']);
	});
});
