import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NavigationProgress from './NavigationProgress.vue';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const bar = (active: boolean) => mount(NavigationProgress, { props: { active, label: 'Loading the screen' }, attachTo: document.body });
const shown = (wrapper: ReturnType<typeof bar>) => wrapper.element.style.display !== 'none';
const value = (wrapper: ReturnType<typeof bar>) => Number(wrapper.attributes('value'));

describe('NavigationProgress', () => {
	it('is a named native progress that stays out of the way while nothing is loading', () => {
		const wrapper = bar(false);

		expect(wrapper.element.tagName).toBe('PROGRESS');
		expect(wrapper.attributes('aria-label')).toBe('Loading the screen');
		expect(shown(wrapper)).toBe(false);
	});

	it('shows nothing for a navigation that ends within the delay', async () => {
		const wrapper = bar(true);

		await vi.advanceTimersByTimeAsync(100);
		await wrapper.setProps({ active: false });
		await vi.advanceTimersByTimeAsync(1000);

		expect(shown(wrapper)).toBe(false);
	});

	it('creeps forward without arriving, then fills and goes away when the navigation ends', async () => {
		const wrapper = bar(true);

		await vi.advanceTimersByTimeAsync(150);
		expect(shown(wrapper)).toBe(true);

		const early = value(wrapper);

		await vi.advanceTimersByTimeAsync(20_000);
		expect(value(wrapper)).toBeGreaterThan(early);
		expect(value(wrapper)).toBeLessThan(93);

		await wrapper.setProps({ active: false });
		expect(value(wrapper)).toBe(100);

		await vi.advanceTimersByTimeAsync(300);
		expect(shown(wrapper)).toBe(false);
	});
});
