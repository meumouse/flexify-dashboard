import { describe, expect, it } from 'vitest';
import { entries } from '../../../build/entries';
import { SCREEN_LOADERS } from '@/shell/navigation/loaders';
import { HOSTED_SCREENS, resolveScreen, screenKey, type ScreenRule } from './screens';

const ADMIN = 'https://site.test/wp-admin/';
const name = (address: string, rules?: ScreenRule[]) => resolveScreen(address, ADMIN, rules)?.name ?? null;

describe('resolveScreen', () => {
	it('finds the screen of an address, absolute or relative, whatever its fragment and filters', () => {
		expect(name('https://site.test/wp-admin/users.php')).toBe('users');
		expect(name('users.php#/user/7')).toBe('users');
		expect(name('/wp-admin/upload.php?mode=grid')).toBe('media');
		expect(name('edit-comments.php?comment_status=moderated')).toBe('comments');
	});

	it('leaves to a page load what is not a screen being shown', () => {
		expect(name('users.php?fd_classic=1')).toBeNull();
		expect(name('users.php?action=delete&user=3&_wpnonce=abc')).toBeNull();
		expect(name('edit-comments.php?action=approvecomment&c=1')).toBeNull();
	});

	it('leaves alone other sites, the front of the site and screens it does not host', () => {
		expect(name('https://other.test/wp-admin/users.php')).toBeNull();
		expect(name('https://site.test/users.php')).toBeNull();
		expect(name('post-new.php')).toBeNull();
		expect(name('admin.php?page=some-plugin')).toBeNull();
		expect(name('not a url', )).toBeNull();
		expect(resolveScreen('users.php', 'nonsense')).toBeNull();
	});

	it('tells menu pages apart by their page argument, and reads wp-admin/ as the dashboard', () => {
		// Rules of the test's own, so it says what the resolver does and not what happens to be hosted.
		const rules: ScreenRule[] = [
			{ name: 'settings', file: 'admin.php', page: 'flexify-dashboard-settings' },
			{ name: 'dashboard', file: 'index.php' },
			{ name: 'posts', file: 'edit.php' },
		];

		expect(name('admin.php?page=flexify-dashboard-settings#/general', rules)).toBe('settings');
		expect(name('admin.php?page=other', rules)).toBeNull();
		expect(name('admin.php', rules)).toBeNull();
		expect(name('https://site.test/wp-admin/', rules)).toBe('dashboard');
		// A page argument on a file that takes none is somebody else's page.
		expect(name('edit.php?page=plugin-under-posts', rules)).toBeNull();
		expect(name('edit.php?post_type=page', rules)).toBe('posts');
	});

	it('works on a site installed in a folder', () => {
		expect(resolveScreen('https://site.test/blog/wp-admin/users.php', 'https://site.test/blog/wp-admin/')?.name).toBe('users');
		expect(resolveScreen('https://site.test/wp-admin/users.php', 'https://site.test/blog/wp-admin/')).toBeNull();
	});

	it('hosts every screen under a name the build has an entry and a loader for', () => {
		const hosted = [...new Set(HOSTED_SCREENS.map((rule) => rule.name))].sort();

		expect(hosted.filter((screen) => !(screen in entries))).toEqual([]);
		// Every rule has code behind it; a loader may have no rule, when only the server can name its screen.
		expect(hosted.filter((screen) => !(screen in SCREEN_LOADERS))).toEqual([]);
		expect(Object.keys(SCREEN_LOADERS).filter((screen) => !(screen in entries))).toEqual([]);
		expect(HOSTED_SCREENS.every((rule) => rule.file.endsWith('.php'))).toBe(true);
	});
});

describe('screenKey', () => {
	it('is the address without its fragment', () => {
		expect(screenKey('https://site.test/wp-admin/users.php?role=editor#/user/7')).toBe('/wp-admin/users.php?role=editor');
		expect(screenKey('https://site.test/wp-admin/users.php')).toBe(screenKey('https://site.test/wp-admin/users.php#/new'));
	});
});
