import { useQuery } from '@pinia/colada';
import { flushPromises } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, inject } from 'vue';
import { HOSTED_BY_SHELL, mountScreen } from './mount';

/** A screen that asks the server for a list and says whether the shell hosts it. */
function screen(fetcher: () => Promise<string>, seen: { data?: unknown; hosted?: boolean }) {
	return defineComponent({
		setup() {
			const query = useQuery({ key: ['list'], query: fetcher });

			seen.hosted = inject(HOSTED_BY_SHELL);

			return () => {
				seen.data = query.data.value;

				return h('p', String(query.data.value));
			};
		},
	});
}

afterEach(() => {
	document.body.innerHTML = '';
});

describe('mountScreen', () => {
	it('returns null when the mount point is not on the page', () => {
		expect(mountScreen('fd-missing', { render: () => h('div') })).toBeNull();
	});

	it('scopes the plugin CSS to the mount point, unless told not to', () => {
		document.body.innerHTML = '<div id="fd-a"></div><div id="fd-b"></div>';

		mountScreen('fd-a', { render: () => h('div') });
		mountScreen('fd-b', { render: () => h('div') }, { isolate: false });

		expect(document.getElementById('fd-a')!.classList.contains('flexify-dashboard-isolation')).toBe(true);
		expect(document.getElementById('fd-b')!.classList.contains('flexify-dashboard-isolation')).toBe(false);
	});

	it('gives a screen on its own a Pinia and a cache of its own', async () => {
		const fetcher = vi.fn(async () => 'rows');
		const seen: { data?: unknown; hosted?: boolean } = {};

		document.body.innerHTML = '<div id="fd-a"></div><div id="fd-b"></div>';
		mountScreen('fd-a', screen(fetcher, seen));
		mountScreen('fd-b', screen(fetcher, seen));
		await flushPromises();

		expect(fetcher).toHaveBeenCalledTimes(2);
		expect(seen.hosted).toBe(false);
	});

	it('draws a hosted screen from the cache the previous screen left in the shell’s Pinia', async () => {
		const pinia = createPinia();
		const fetcher = vi.fn(async () => 'rows');
		const seen: { data?: unknown; hosted?: boolean } = {};

		for (let visit = 0; visit < 3; visit++) {
			document.body.innerHTML = '<div id="fd-a"></div>';
			seen.data = undefined;

			const app = mountScreen('fd-a', screen(fetcher, seen), { pinia })!;

			await flushPromises();
			expect(seen.data).toBe('rows');
			expect(seen.hosted).toBe(true);
			app.unmount();
		}

		expect(fetcher).toHaveBeenCalledTimes(1);
	});
});
