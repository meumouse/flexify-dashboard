import { describe, expect, it } from 'vitest';
import { statusReportText, statusValue } from './systemStatus';

describe('system status', () => {
	it('writes values as text', () => {
		expect(statusValue(true)).toBe('Yes');
		expect(statusValue(false, 'Sim', 'Não')).toBe('Não');
		expect(statusValue(['a', 'b'])).toBe('a, b');
		expect(statusValue('')).toBe('–');
	});

	it('makes a text report by section', () => {
		expect(statusReportText([{ title: 'Environment', rows: [{ label: 'PHP', value: '8.2' }] }])).toBe('### Environment ###\n\nPHP: 8.2');
	});
});
