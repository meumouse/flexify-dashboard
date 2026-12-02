import { describe, expect, it } from 'vitest';
import { pendingCount, updateTasks, type UpdatesAnswer } from './updates';

const answer = (extra: Partial<UpdatesAnswer> = {}): UpdatesAnswer => ({
	core: { current: '7.1.5', latest: '', locale: '', auto_major: false, auto_fixed: false },
	plugins: [],
	themes: [],
	translations: 0,
	last_checked: '',
	direct: true,
	can: { core: true, plugins: true, themes: true, translations: true },
	...extra,
});

describe('updates', () => {
	it('lists plugins, then themes, then the translations, each with its route', () => {
		const tasks = updateTasks(
			answer({
				plugins: [{ file: 'akismet/akismet.php', slug: 'akismet', name: 'Akismet', version: '1.0', new_version: '2.0', has_package: true }],
				themes: [{ stylesheet: 'twenty four', name: 'Twenty Four', version: '1.0', new_version: '1.1', has_package: true }],
				translations: 3,
			}),
			'No package',
		);

		expect(tasks.map((task) => task.path)).toEqual(['plugin/update/akismet', 'themes/twenty%20four/update', 'updates/translations']);
		expect(tasks[0]).toMatchObject({ id: 'plugin:akismet/akismet.php', versions: '1.0 → 2.0', blocked: '' });
	});

	it('marks what WordPress cannot download as not runnable from here', () => {
		const [task] = updateTasks(answer({ plugins: [{ file: 'pro/pro.php', slug: 'pro', name: 'Pro', version: '1.0', new_version: '2.0', has_package: false }] }), 'Needs a licence');

		expect(task!.blocked).toBe('Needs a licence');
	});

	it('leaves the translations out for who may not update them', () => {
		expect(updateTasks(answer({ translations: 2, can: { core: true, plugins: true, themes: true, translations: false } }), '')).toEqual([]);
	});

	it('counts what is waiting, WordPress included', () => {
		expect(pendingCount(answer())).toBe(0);
		expect(pendingCount(answer({ core: { current: '7.1.5', latest: '7.2', locale: 'en_US', auto_major: false, auto_fixed: false }, translations: 4 }))).toBe(2);
	});
});
