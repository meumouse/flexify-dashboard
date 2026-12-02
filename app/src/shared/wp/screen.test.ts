import { describe, expect, it } from 'vitest';
import { parseScreen } from './screen';

describe('parseScreen', () => {
	it('reads the classic address and the help tabs', () => {
		const screen = parseScreen({
			classic_url: '/wp-admin/users.php?fd_classic=1',
			help: { tabs: [{ id: 'overview', title: 'Overview', content: '<p>Lists the users.</p>' }], sidebar: '<p>More</p>' },
		});

		expect(screen.classicUrl).toBe('/wp-admin/users.php?fd_classic=1');
		expect(screen.help.tabs).toEqual([{ id: 'overview', title: 'Overview', content: '<p>Lists the users.</p>' }]);
		expect(screen.help.sidebar).toBe('<p>More</p>');
	});

	it('is empty for a page that replaced no screen', () => {
		expect(parseScreen(null)).toEqual({ classicUrl: '', help: { tabs: [], sidebar: '' } });
	});

	it('drops tabs with nothing to show and tolerates a malformed block', () => {
		const screen = parseScreen({ classic_url: 12, help: { tabs: [{ id: 'a', title: 'A', content: '' }, 'x', { id: 'b', title: 'B', content: '<p>b</p>' }], sidebar: null } });

		expect(screen.classicUrl).toBe('');
		expect(screen.help.tabs.map((tab) => tab.id)).toEqual(['b']);
		expect(screen.help.sidebar).toBe('');
	});
});
