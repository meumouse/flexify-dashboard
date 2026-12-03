import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetBoot } from '@/core/boot';
import AppTopbar from './AppTopbar.vue';

/** The bell as the bar draws it with this many notifications. */
function bell(count: number) {
	const wrapper = mount(AppTopbar, { props: { collapsed: false, searchEnabled: true, notificationsCount: count } });
	const button = wrapper.get('[data-testid="notifications-button"]');

	return { name: button.attributes('aria-label') ?? '', badge: button.find('span[aria-hidden="true"]') };
}

/** The name as axe matches it against the visible text: what sits in parentheses is dropped. */
const withoutParentheticals = (name: string) => name.replace(/\([^()]*\)/g, '');

describe('the notifications bell', () => {
	beforeEach(() => {
		document.body.innerHTML = '';
		resetBoot();
		setActivePinia(createPinia());
	});

	it('is named for what it opens while there is nothing to read', () => {
		const { name, badge } = bell(0);

		expect(name).toBe('Notifications');
		expect(badge.exists()).toBe(false);
	});

	it.each([
		[1, '1'],
		[12, '9+'],
	])('says the count its badge shows, outside parentheses (%i)', (count, shown) => {
		const { name, badge } = bell(count);

		expect(badge.text()).toBe(shown);
		expect(withoutParentheticals(name)).toContain(shown);
	});
});
