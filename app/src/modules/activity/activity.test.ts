import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountForTest, printBootPage, settle, stubFetch } from '@/modules/users/testing';
import Select from '@/ui/Select.vue';
import ActivityApp from './ActivityApp.vue';
import { changesOf, lookOf, subjectOf, userName, type Activity } from './activity';
import { routes } from './routes';

const entry = (id: number, action: string, name: string): Activity => ({
	id,
	user_id: 1,
	user: { id: 1, display_name: 'Maria Silva' },
	action,
	object_type: 'post',
	object_id: 100,
	object_name: name,
	ip_address: '192.0.2.10',
	created_at: '2026-10-01 10:00:00',
	old_value: { title: 'Old', status: 'draft' },
	new_value: { title: 'New', status: 'draft' },
});

const log = [entry(900, 'updated', 'Como vender mais no Pix'), entry(901, 'created', 'Guia de frete')];

const STATS = {
	total: 128,
	actions: [{ action: 'updated', count: 70 }],
	object_types: [{ object_type: 'post', count: 90 }],
	top_users: [{ user_id: 1, count: 70, user: { id: 1, display_name: 'Maria Silva' } }],
};

const respond = ({ url }: { url: string }) => {
	if (url.includes('/stats')) {
		return STATS;
	}

	const single = url.match(/activity-log\/(\d+)/);

	return single ? log.find((item) => item.id === Number(single[1])) : log;
};

beforeEach(() => printBootPage());

afterEach(() => {
	vi.unstubAllGlobals();
	document.body.innerHTML = '';
});

describe('activity helpers', () => {
	it('says what an entry is about, in the words the log kept', () => {
		expect(subjectOf(log[0])).toBe('Como vender mais no Pix');
		expect(subjectOf({ ...log[0], object_name: undefined, metadata: { title: 'From metadata' } })).toBe('From metadata');
		expect(subjectOf({ ...log[0], object_name: undefined, new_value: undefined })).toBe('post #100');
	});

	it('has a look for an action it does not know', () => {
		expect(lookOf('updated').icon).toBe('edit');
		expect(lookOf('something_new').icon).toBe('history');
	});

	it('reads a name however the log spelled it', () => {
		expect(userName({ id: 1, display_name: 'Maria' })).toBe('Maria');
		expect(userName({ id: 1, name: 'Maria' })).toBe('Maria');
		expect(userName(undefined)).toBe('');
	});

	it('lines up before and after over the keys of both', () => {
		expect(changesOf({ title: 'Old', gone: 1 }, { title: 'New' })).toEqual([
			{ key: 'title', before: 'Old', after: 'New', changed: true },
			{ key: 'gone', before: '1', after: '—', changed: true },
		]);
	});
});

describe('activity screen', () => {
	it('shows the log with who did what', async () => {
		stubFetch(respond);

		const { wrapper } = await mountForTest(ActivityApp, routes);

		expect(wrapper.text()).toContain('Como vender mais no Pix');
		expect(wrapper.text()).toContain('Maria Silva');
	});

	it('offers only the actions the log actually holds', async () => {
		stubFetch(respond);

		const { wrapper } = await mountForTest(ActivityApp, routes);
		const action = wrapper.findAllComponents(Select).find((select) => select.props('options').some((option: { value: string }) => option.value === 'updated'));

		expect(action?.props('options').map((option: { label: string }) => option.label)).toEqual(['Any action', 'updated (70)']);
	});

	it('narrows by action on the server', async () => {
		const sent = stubFetch(respond);
		const { wrapper, router } = await mountForTest(ActivityApp, routes);
		const action = wrapper.findAllComponents(Select).find((select) => select.props('options').some((option: { value: string }) => option.value === 'updated'))!;

		action.vm.$emit('update:modelValue', 'updated');
		await settle();

		expect(router.currentRoute.value.query.action).toBe('updated');
		expect(sent.some((request) => request.url.includes('activity-log?') && request.url.includes('action=updated'))).toBe(true);
	});

	it('opens an entry with what changed', async () => {
		stubFetch(respond);

		const { wrapper } = await mountForTest(ActivityApp, routes, '/entry/900');

		expect(wrapper.text()).toContain('What changed');
		expect(wrapper.text()).toContain('Old');
		expect(wrapper.text()).toContain('192.0.2.10');
	});
});
