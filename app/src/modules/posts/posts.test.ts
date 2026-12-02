import { PiniaColada } from '@pinia/colada';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { resetApiClients } from '@/core/api';
import { resetBoot } from '@/core/boot';
import PostsCalendar from './PostsCalendar.vue';
import PostsPage from './PostsPage.vue';
import { canMoveTo, groupByDay, isoDate, monthGrid, rescheduledDate, type CalendarPost } from './calendar';
import { filtersToQuery, readFilters, runInSequence } from './listing';
import { applyStoredColumns, buildPostsUrl, countChildren, flattenPosts, readPostsPayload, viewParams } from './postsData';
import { routes } from './routes';
import type { PostRow, PostsPayload, PostsQuery } from './types';

const post = (id: number, title: string, status = 'publish', children: PostRow[] = []): PostRow => ({
	id,
	title: { value: title, image_url: null },
	type: 'post',
	rest_base: 'posts',
	edit_url: `https://site.test/wp-admin/post.php?post=${id}&action=edit`,
	view_url: `https://site.test/?p=${id}`,
	single_status: status,
	is_editable: true,
	row_actions: [],
	children,
	depth: 0,
	cell_classes: {},
	status: { value: status, label: status === 'publish' ? 'Published' : 'Draft' },
	author: { id: 7, name: 'Maria Silva' },
	date: '<span title="2026-10-01">2 dias atrás</span>',
});

const payload: PostsPayload = {
	items: [post(1, 'Como vender mais no Pix'), post(2, 'Guia de frete', 'draft')],
	total: 2,
	pages: 1,
	columns: {
		title: { key: 'title', label: 'Title', sort_key: 'title', active: true },
		status: { key: 'status', label: 'Status', sort_key: false, active: true },
		author: { key: 'author', label: 'Author', sort_key: 'author', active: true },
		date: { key: 'date', label: 'Published', sort_key: 'date', active: true },
	},
	column_classes: {},
	custom_styles: [],
	views: {
		all: { value: 'all', label: 'All <span class="count">(2)</span>', count: 2, current: true, query_params: { post_status: ['any'] } },
		draft: { value: 'draft', label: 'Draft <span class="count">(1)</span>', count: 1, current: false, query_params: { post_status: 'draft' } },
	},
};

type Write = { method: string; url: string; body: unknown };

/** Answers the data page with the payload and the REST routes like WordPress would; records writes. */
function stubFetch(writes: Write[] = [], calendar: CalendarPost[] = []) {
	return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
		const url = new URL(String(input));
		const method = init?.method ?? 'GET';
		const json = (body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status: 200, headers });

		if (method !== 'GET') {
			writes.push({ method, url: url.toString(), body: init?.body ? JSON.parse(String(init.body)) : null });

			return json({});
		}

		if (url.searchParams.get('page') === 'flexify-dashboard-posts-data') {
			return json(payload);
		}

		if (/wp\/v2\/posts\/1$/.test(url.pathname)) {
			return json({ id: 1, title: { raw: 'Como vender mais no Pix', rendered: 'Como vender mais no Pix' }, slug: 'pix', status: 'publish', author: 7 });
		}

		if (/wp\/v2\/posts$/.test(url.pathname)) {
			return json(calendar, { 'X-WP-Total': String(calendar.length), 'X-WP-TotalPages': '1' });
		}

		return json([]);
	});
}

function printPage(): void {
	document.body.innerHTML = `
		<script id="fd-script" rest-base="https://site.test/wp-json/" rest-nonce="nonce-1" admin-url="https://site.test/wp-admin/" user-id="7"
			post_types='{"post":{"name":"post","rest_base":"posts","labels":{"name":"Posts","new_item":"Novo post"}}}'></script>
		<script id="fd-posts-script" post_statuses='[{"value":"publish","label":"Published"},{"value":"draft","label":"Draft"}]' supports_categories="true" supports_tags="true"></script>
	`;
}

const wrappers: VueWrapper[] = [];

async function mountWith(component: object, props: Record<string, unknown> = {}) {
	const router = createRouter({ history: createMemoryHistory(), routes });

	await router.push('/');

	const wrapper = mount(component, { props, attachTo: document.body, global: { plugins: [createPinia(), PiniaColada, router] } });

	wrappers.push(wrapper);
	await flushPromises();

	return wrapper;
}

/** The first element matching a selector whose text is `text` (rows are drawn twice: table and card). */
function byText(wrapper: VueWrapper, selector: string, text: string | RegExp) {
	const found = wrapper.findAll(selector).find((element) => (typeof text === 'string' ? element.text() === text || element.attributes('aria-label') === text : text.test(element.text())));

	if (!found) {
		throw new Error(`No ${selector} with ${text}`);
	}

	return found;
}

beforeEach(() => {
	resetBoot();
	resetApiClients();
	window.localStorage.clear();
	printPage();
});

afterEach(() => {
	wrappers.splice(0).forEach((wrapper) => wrapper.unmount());
	vi.restoreAllMocks();
	vi.useRealTimers();
	document.body.innerHTML = '';
});

describe('posts request', () => {
	const query: PostsQuery = { post_type: 'post', search: 'pix', page: 2, per_page: 20, orderby: 'title', order: 'ASC', view: 'draft', categories: [3, 9], start_date: '', end_date: '' };

	it('asks the data page for what the filters say', () => {
		const url = new URL(buildPostsUrl('https://site.test/wp-admin/', 'nonce-1', query, 7));

		expect(url.pathname).toContain('admin.php');
		expect(url.searchParams.get('page')).toBe('flexify-dashboard-posts-data');
		expect(url.searchParams.get('_wpnonce')).toBe('nonce-1');
		expect(url.searchParams.get('paged')).toBe('2');
		expect(url.searchParams.get('s')).toBe('pix');
		expect(url.searchParams.get('categories')).toBe('3,9');
		expect(url.searchParams.get('post_status')).toBe('draft');
		expect(url.searchParams.has('start_date')).toBe(false);
	});

	it('knows what a view narrows the list to without having been told', () => {
		expect(viewParams('all', 7)).toEqual({ post_status: 'any' });
		expect(viewParams('pending', 7)).toEqual({ post_status: 'pending' });
		expect(viewParams('mine', 7)).toEqual({ author: '7' });
	});

	it('reads the payload, and says so when the endpoint answers with something else', () => {
		expect(readPostsPayload(payload).items).toHaveLength(2);
		expect(() => readPostsPayload(null)).toThrow(/could not be read/);
		expect(() => readPostsPayload({ error: 'Invalid request' })).toThrow();
	});
});

describe('list helpers', () => {
	it('keeps the filters in the address, leaving the defaults out', () => {
		const defaults = { view: 'all', page: 1 };

		expect(filtersToQuery(defaults, { view: 'draft', page: 1 })).toEqual({ view: 'draft' });
		expect(readFilters(defaults, { page: '3' })).toEqual({ view: 'all', page: 3 });
		expect(readFilters(defaults, { page: 'nope' })).toEqual({ view: 'all', page: 1 });
	});

	it('runs a bulk action one item at a time, counting what failed', async () => {
		const order: number[] = [];
		const failed = await runInSequence([1, 2, 3], async (id) => {
			order.push(id);

			if (id === 2) {
				throw new Error('no');
			}
		});

		expect(order).toEqual([1, 2, 3]);
		expect(failed).toBe(1);
	});
});

describe('hierarchical posts', () => {
	const tree = [post(1, 'Parent', 'publish', [post(2, 'Child', 'publish', [post(3, 'Grandchild')])])];

	it('leaves children out until their parent is open', () => {
		expect(flattenPosts(tree, [], false)).toHaveLength(1);
		expect(flattenPosts(tree, [1], false)).toHaveLength(2);
		expect(flattenPosts(tree, [1, 2], false)).toHaveLength(3);
		expect(flattenPosts(tree, [], true)).toHaveLength(3);
	});

	it('counts every descendant, not just the immediate ones', () => {
		expect(countChildren(tree[0])).toBe(2);
	});
});

describe('column preferences', () => {
	const columns = [
		{ key: 'title', label: 'Title', sort_key: 'title' as const, active: true },
		{ key: 'author', label: 'Author', sort_key: 'author' as const, active: true },
		{ key: 'date', label: 'Published', sort_key: 'date' as const, active: true },
	];

	it('applies the stored order and visibility', () => {
		const applied = applyStoredColumns(columns, [
			{ key: 'date', active: true },
			{ key: 'title', active: false },
		]);

		expect(applied.map((column) => column.key)).toEqual(['date', 'title', 'author']);
		expect(applied[1].active).toBe(false);
	});

	it('keeps a column the site added after the preference was stored', () => {
		const applied = applyStoredColumns(columns, [{ key: 'date', active: true }]);

		expect(applied.map((column) => column.key)).toEqual(['date', 'title', 'author']);
		expect(applied.every((column) => column.active)).toBe(true);
	});
});

describe('calendar arithmetic', () => {
	const entry = (id: number, status: string, date: string, title = `Post ${id}`): CalendarPost => ({ id, status, date, title: { rendered: title } });

	it('groups posts by their day, earliest first', () => {
		const days = groupByDay([entry(1, 'future', '2026-10-10T15:00:00'), entry(2, 'draft', '2026-10-10T08:00:00'), entry(3, 'publish', '2026-10-02T09:00:00')]);

		expect(Object.keys(days).sort()).toEqual(['2026-10-02', '2026-10-10']);
		expect(days['2026-10-10'].map((item) => item.id)).toEqual([2, 1]);
	});

	it('keeps the time of day when a post moves to another day', () => {
		expect(rescheduledDate('2026-10-10T15:30:00', new Date(2026, 9, 14))).toBe('2026-10-14T15:30:00');
	});

	it('moves scheduled posts and drafts forward, never published ones or into the past', () => {
		const today = new Date(2026, 9, 8);

		expect(canMoveTo(entry(1, 'future', '2026-10-10T09:00:00'), new Date(2026, 9, 12), today)).toBe(true);
		expect(canMoveTo(entry(2, 'draft', '2026-10-10T09:00:00'), new Date(2026, 9, 8), today)).toBe(true);
		expect(canMoveTo(entry(3, 'future', '2026-10-10T09:00:00'), new Date(2026, 9, 7), today)).toBe(false);
		expect(canMoveTo(entry(4, 'publish', '2026-10-01T09:00:00'), new Date(2026, 9, 20), today)).toBe(false);
		expect(canMoveTo(entry(5, 'future', '2026-10-10T09:00:00'), new Date(2026, 9, 10), today)).toBe(false);
	});

	it('draws six whole weeks starting on the first day of the week', () => {
		const grid = monthGrid(new Date(2026, 9, 1), 1);

		expect(grid).toHaveLength(42);
		expect(grid[0].getDay()).toBe(1);
		expect(isoDate(grid[0])).toBe('2026-09-28');
	});
});

describe('posts screen', () => {
	it('shows the list with the views the site sent', async () => {
		stubFetch();
		const wrapper = await mountWith(PostsPage);

		await vi.waitFor(() => expect(wrapper.text()).toContain('Como vender mais no Pix'));

		const tabs = wrapper.findAll('[role="tab"]').map((tab) => tab.text());

		expect(tabs).toEqual(['All (2)', 'Draft (1)']);
	});

	it('changes the status from the badge', async () => {
		const writes: Write[] = [];

		stubFetch(writes);
		const wrapper = await mountWith(PostsPage);

		await vi.waitFor(() => expect(wrapper.text()).toContain('Como vender mais no Pix'));
		await byText(wrapper, 'button', 'Status: Published').trigger('click');
		await vi.waitFor(() => expect(wrapper.findAll('[role="menuitem"]').length).toBeGreaterThan(0));
		await byText(wrapper, '[role="menuitem"]', 'Draft').trigger('click');
		await vi.waitFor(() => expect(writes).toHaveLength(1));

		expect(writes[0].url).toContain('wp/v2/posts/1');
		expect(writes[0].body).toEqual({ status: 'draft' });
	});

	it('saves only the field a quick edit changed', async () => {
		const writes: Write[] = [];

		stubFetch(writes);
		const wrapper = await mountWith(PostsPage);

		await vi.waitFor(() => expect(wrapper.text()).toContain('Como vender mais no Pix'));
		await byText(wrapper, 'button', 'Actions for “Como vender mais no Pix”').trigger('click');
		await vi.waitFor(() => expect(wrapper.findAll('[role="menuitem"]').length).toBeGreaterThan(0));
		await byText(wrapper, '[role="menuitem"]', 'Quick edit').trigger('click');

		const form = () => wrapper.find('#fd-posts-quick-edit');

		await vi.waitFor(() => expect(form().findAll('input').length).toBeGreaterThan(0));

		const save = byText(wrapper, 'button', 'Save changes');

		// Nothing changed yet: nothing to send.
		expect(save.attributes('disabled')).toBeDefined();

		await form().findAll('input')[0].setValue('Novo título');
		await form().trigger('submit');
		await vi.waitFor(() => expect(writes).toHaveLength(1));

		expect(writes[0].url).toContain('wp/v2/posts/1');
		expect(writes[0].body).toEqual({ title: 'Novo título' });
	});
});

describe('editorial calendar', () => {
	it('puts each post on its day and reschedules one dropped on another', async () => {
		// Only Date is faked: the queries still need real timers to settle.
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(new Date(2026, 9, 8, 12));

		const writes: Write[] = [];

		stubFetch(writes, [{ id: 7, status: 'future', date: '2026-10-10T10:00:00', title: { rendered: 'Lançamento da coleção' } }]);

		const wrapper = await mountWith(PostsCalendar, { restBase: 'posts' });

		await vi.waitFor(() => expect(wrapper.text()).toContain('Lançamento da coleção'));

		const chip = byText(wrapper, 'a', 'Lançamento da coleção');
		const transfer = { setData: () => undefined, effectAllowed: '' };

		await chip.trigger('dragstart', { dataTransfer: transfer });

		const cell = wrapper.find('[data-day="2026-10-14"]');

		await cell.trigger('dragover', { dataTransfer: transfer });
		await cell.trigger('drop', { dataTransfer: transfer });
		await vi.waitFor(() => expect(writes).toHaveLength(1));

		expect(writes[0].url).toContain('wp/v2/posts/7');
		expect(writes[0].body).toEqual({ date: '2026-10-14T10:00:00' });
	});
});
