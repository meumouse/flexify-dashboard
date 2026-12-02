import { PiniaColada } from '@pinia/colada';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { resetApiClients } from '@/core/api';
import { resetBoot } from '@/core/boot';
import CommentsPage from './CommentsPage.vue';
import { changedFields, draftOf, postOf, queryStatus, type Comment } from './comments';
import { routes } from './routes';

const comment = (id: number, author: string, status: string): Comment => ({
	id,
	author_name: author,
	author_email: `${author.toLowerCase()}@example.com`,
	author_url: '',
	author_ip: '192.0.2.10',
	author_avatar_urls: {},
	content: { rendered: '<p>Adorei o artigo</p>', raw: 'Adorei o artigo' },
	date: '2026-10-01T10:00:00',
	status,
	post: 100,
	parent: 0,
	link: 'https://site.test/?p=100#comment-1',
	type: 'comment',
	_embedded: { up: [{ id: 100, title: { rendered: 'Como vender mais no Pix' }, link: 'https://site.test/?p=100' }] },
});

const list = [comment(500, 'Ana', 'approved'), comment(501, 'Bruno', 'hold')];

type Write = { method: string; url: string; body: unknown };

/** Answers the comments routes like WordPress would, and records every write. */
function stubFetch(writes: Write[] = []) {
	return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
		const url = new URL(String(input));
		const method = init?.method ?? 'GET';

		if (method !== 'GET') {
			writes.push({ method, url: url.toString(), body: init?.body ? JSON.parse(String(init.body)) : null });

			return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
		}

		const single = url.pathname.match(/comments\/(\d+)$/);

		if (single) {
			return new Response(JSON.stringify(list.find((item) => item.id === Number(single[1]))), { status: 200 });
		}

		// WordPress reads `approve`, and answers `approved`.
		const status = url.searchParams.get('status');
		const wanted = status === 'approve' ? 'approved' : status;
		const body = !wanted || wanted === 'all' ? list : list.filter((item) => item.status === wanted);

		return new Response(JSON.stringify(body), { status: 200, headers: { 'X-WP-Total': String(body.length), 'X-WP-TotalPages': '1' } });
	});
}

async function mountScreen(path = '/') {
	const router = createRouter({ history: createMemoryHistory(), routes });

	await router.push(path);

	const wrapper = mount(CommentsPage, { attachTo: document.body, global: { plugins: [createPinia(), PiniaColada, router] } });

	await flushPromises();
	await vi.waitFor(() => expect(wrapper.text()).not.toBe(''));

	return { wrapper, router };
}

beforeEach(() => {
	resetBoot();
	resetApiClients();
	document.body.innerHTML = '<script id="fd-script" rest-base="https://site.test/wp-json/" rest-nonce="n" admin-url="https://site.test/wp-admin/" user-id="1"></script>';
});

afterEach(() => {
	vi.restoreAllMocks();
	document.body.innerHTML = '';
});

describe('comment helpers', () => {
	it('reads the post a comment was left on out of what it brought with it', () => {
		expect(postOf(list[0])?.title?.rendered).toBe('Como vender mais no Pix');
		expect(postOf({ ...list[0], _embedded: undefined })).toBeUndefined();
	});

	it('asks for approved comments the way WP_Comment_Query understands', () => {
		expect(queryStatus('approved')).toBe('approve');
		expect(queryStatus('hold')).toBe('hold');
		expect(queryStatus('all')).toBe('all');
	});

	it('sends only the fields that changed', () => {
		const original = draftOf(list[0]);

		expect(changedFields({ ...original, status: 'hold' }, original)).toEqual({ status: 'hold' });
		expect(changedFields(original, original)).toEqual({});
	});
});

describe('comments screen', () => {
	it('shows the comment and what it was left on', async () => {
		stubFetch();
		const { wrapper } = await mountScreen();

		await vi.waitFor(() => expect(wrapper.text()).toContain('Ana'));

		const links = wrapper.findAll('a').filter((link) => link.text() === 'Como vender mais no Pix');

		expect(links).toHaveLength(2);
	});

	it('counts each status from the pagination headers', async () => {
		stubFetch();
		const { wrapper } = await mountScreen();

		await vi.waitFor(() => {
			const tabs = wrapper.findAll('[role="tab"]').map((tab) => tab.text());

			expect(tabs).toEqual(expect.arrayContaining(['Approved (1)', 'Pending (1)', 'Spam (0)']));
		});
	});

	it('approves the selected comments one request at a time', async () => {
		const writes: Write[] = [];

		stubFetch(writes);
		const { wrapper } = await mountScreen();

		await vi.waitFor(() => expect(wrapper.text()).toContain('Bruno'));

		const boxes = wrapper.findAll('label').filter((label) => /Select the comment by (Ana|Bruno)/.test(label.text()));

		// Each row is drawn twice (table and phone card); one box of each is enough.
		await boxes.find((label) => label.text().includes('Ana'))!.find('input').setValue(true);
		await boxes.find((label) => label.text().includes('Bruno'))!.find('input').setValue(true);

		const approve = wrapper.findAll('[data-fd-component="bulk-bar"] button').find((button) => button.text() === 'Approve');

		await approve!.trigger('click');
		await vi.waitFor(() => expect(writes).toHaveLength(2));

		expect(writes.map((write) => write.url)).toEqual([expect.stringContaining('comments/500'), expect.stringContaining('comments/501')]);
		expect(writes[0].body).toEqual({ status: 'approved' });
	});

	it('replies to a comment on its own page', async () => {
		const writes: Write[] = [];

		stubFetch(writes);
		const { wrapper } = await mountScreen('/comment/501');

		await vi.waitFor(() => expect(wrapper.text()).toContain('Send reply'));

		const textareas = wrapper.findAll('textarea');

		await textareas[textareas.length - 1].setValue('Obrigado!');
		await wrapper.find('form').trigger('submit');
		await vi.waitFor(() => expect(writes).toHaveLength(1));

		expect(writes[0].url).toMatch(/wp\/v2\/comments$/);
		expect(writes[0].body).toEqual({ post: 100, parent: 501, content: 'Obrigado!', status: 'approved' });
	});
});
