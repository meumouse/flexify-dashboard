import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import Drawer from './Drawer.vue';
import Modal from './Modal.vue';

/**
 * The overlays sit on the native `<dialog>`: the browser owns focus, Escape and the backdrop. What the
 * kit owns is the link between `v-model:open` and the element, and what `closedby` cannot do yet.
 */

afterEach(() => {
	document.body.innerHTML = '';
});

const mountModal = (props: Record<string, unknown> = {}) =>
	mount(Modal, {
		props: { title: 'Delete order', open: true, ...props },
		slots: { default: '<p>Body</p>', footer: '<button>Cancel</button>' },
		attachTo: document.body,
	});

describe('Modal', () => {
	it('opens as a modal dialog, named by its title', async () => {
		const wrapper = mountModal({ description: 'This cannot be undone.' });

		await nextTick();

		const dialog = wrapper.find('dialog').element as HTMLDialogElement;

		expect(dialog.open).toBe(true);
		expect(dialog.getAttribute('role')).toBeNull();
		expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)?.textContent).toBe('Delete order');
		expect(document.getElementById(dialog.getAttribute('aria-describedby')!)?.textContent).toBe('This cannot be undone.');
	});

	it('follows the browser when it closes the dialog', async () => {
		const wrapper = mountModal();

		await nextTick();
		wrapper.find('dialog').element.dispatchEvent(new Event('close'));

		expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false]);
	});

	it('lets Escape close it, unless it is persistent', async () => {
		const dismissible = mountModal();
		const persistent = mountModal({ persistent: true });

		await nextTick();

		const escape = (wrapper: ReturnType<typeof mountModal>) => {
			const event = new Event('cancel', { cancelable: true });

			wrapper.find('dialog').element.dispatchEvent(event);

			return event.defaultPrevented;
		};

		expect(escape(dismissible)).toBe(false);
		expect(escape(persistent)).toBe(true);
		expect(persistent.find('dialog').attributes('closedby')).toBe('none');
		expect(persistent.find('button[aria-label="Close"]').exists()).toBe(false);
	});

	it('closes the element when the model closes', async () => {
		const wrapper = mountModal();

		await nextTick();
		await wrapper.setProps({ open: false });

		expect((wrapper.find('dialog').element as HTMLDialogElement).open).toBe(false);
		expect(wrapper.text()).not.toContain('Body');
	});
});

describe('Drawer', () => {
	it('is a light-dismissable modal dialog pinned to its side', async () => {
		const wrapper = mount(Drawer, { props: { title: 'Menu', open: true, side: 'right' }, slots: { default: 'Links' }, attachTo: document.body });

		await nextTick();

		const dialog = wrapper.find('dialog');

		expect((dialog.element as HTMLDialogElement).open).toBe(true);
		expect(dialog.attributes('closedby')).toBe('any');
		expect(dialog.attributes('data-fd-variant')).toBe('right');
		expect(wrapper.text()).toContain('Links');
	});
});
