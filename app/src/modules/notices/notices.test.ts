import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { button, mountForTest, printBootPage, settle, stubFetch } from '@/modules/users/testing';
import NoticesApp from './NoticesApp.vue';
import { draftOf, noticePayload, roleSlugs, type Notice, type NoticeMeta } from './notices';
import { routes } from './routes';

const notice = (id: number, title: string, status: string, roles: NoticeMeta['roles'] = []): Notice => ({
	id,
	title: { rendered: title, raw: title },
	content: { rendered: `<p>${title}.</p>`, raw: `<p>${title}.</p>` },
	status,
	date: '2026-10-01T10:00:00',
	modified: '2026-10-01T10:00:00',
	meta: { notice_type: 'info', roles, dismissible: true, seen_by: [] },
});

const list = [notice(800, 'Manutenção na sexta', 'publish'), notice(801, 'Licença expira', 'draft', [{ type: 'role', value: 'administrator', id: '' }])];

const respond = ({ url, method }: { url: string; method: string }) => {
	if (method !== 'GET') {
		return list[0];
	}

	if (url.includes('user-roles')) {
		return [{ value: 'administrator', label: 'Administrador' }];
	}

	const single = url.match(/notices\/(\d+)/);

	return single ? list.find((item) => item.id === Number(single[1])) : list;
};

/** The switch a FormField labels. */
const switchLabelled = (text: string) => {
	const label = [...document.querySelectorAll('label')].find((element) => element.textContent?.trim() === text)!;

	return document.getElementById(label.htmlFor) as HTMLButtonElement;
};

beforeEach(() => printBootPage());

afterEach(() => {
	vi.unstubAllGlobals();
	document.body.innerHTML = '';
});

describe('notice data', () => {
	it('reads the audience in either shape the meta has held', () => {
		expect(roleSlugs([{ type: 'role', value: 'editor' }, 'author', { type: 'user', id: 3 }])).toEqual(['editor', 'author']);
	});

	it('saves roles as the objects the meta schema and the notifications panel expect', () => {
		const payload = noticePayload({ ...draftOf(list[0]), roles: ['editor'] }, [{ type: 'user', id: 3, value: '' }]);

		expect((payload.meta as { roles: unknown[] }).roles).toEqual([
			{ type: 'role', value: 'editor', id: '' },
			{ type: 'user', value: '', id: '3' },
		]);
	});
});

describe('notices screen', () => {
	it('shows who each notice is for', async () => {
		stubFetch(respond);

		const { wrapper } = await mountForTest(NoticesApp, routes);

		expect(wrapper.text()).toContain('Manutenção na sexta');
		expect(wrapper.text()).toContain('Everyone');
		expect(wrapper.text()).toContain('Administrador');
	});

	it('saves a paused notice as a draft, not as published', async () => {
		const sent = stubFetch(respond);

		await mountForTest(NoticesApp, routes, '/notice/800');

		switchLabelled('Show this notice').click();
		await settle();
		button('Save').click();
		await settle();

		const writes = sent.filter((request) => request.method === 'POST');

		expect(writes).toHaveLength(1);
		expect(writes[0].url).toContain('flexify-dashboard-notices/800');
		expect((writes[0].body as { status: string }).status).toBe('draft');
	});
});
