import { describe, expect, it } from 'vitest';
import { accessibleNoticeHtml } from './useNotices';

describe('accessibleNoticeHtml', () => {
	it('makes an image without alt decorative and keeps an alt that was written', () => {
		expect(accessibleNoticeHtml('<img src="logo.png"><img src="a.png" alt="Acme">')).toBe('<img src="logo.png" alt=""><img src="a.png" alt="Acme">');
	});

	it('names an empty dismiss button, and an empty control with a title after its title', () => {
		const html = accessibleNoticeHtml('<button class="notice-dismiss custom-dismiss-button"></button><a href="#" title="Settings"></a>');

		expect(html).toContain('aria-label="Dismiss"');
		expect(html).toContain('aria-label="Settings"');
	});

	it('leaves alone what already has a name, and what it cannot name', () => {
		const html = '<button>Save</button><button aria-label="Hide"></button><a href="#"><img src="a.png" alt="Docs"></a><button class="toggle"></button>';

		expect(accessibleNoticeHtml(html)).toBe(html);
	});
});
