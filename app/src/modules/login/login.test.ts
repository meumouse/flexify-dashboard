import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LoginScreen from './LoginScreen.vue';
import { asideBackground, errorFrom, hexToRgb, siteInfoFrom, type LoginConfig } from './login';

/**
 * The login screen runs for somebody who is not signed in, so what it sends and what it says when the
 * server refuses is all there is.
 */

const config: LoginConfig = {
	ajaxUrl: 'https://site.test/wp-admin/admin-ajax.php',
	loginAjaxAction: 'flexify_dashboard_login',
	loginNonce: 'nonce-1',
	redirectTo: '/wp-admin/',
	adminUrl: '/wp-admin/',
	siteName: 'Loja de exemplo',
};

const stubFetch = (answer: unknown, ok = true) => {
	const spy = vi.fn(async () => new Response(JSON.stringify(answer), { status: ok ? 200 : 403, headers: { 'Content-Type': 'application/json' } }));

	vi.stubGlobal('fetch', spy);

	return spy;
};

const render = (overrides: LoginConfig = {}) => mount(LoginScreen, { props: { config: { ...config, ...overrides } }, attachTo: document.body });

const field = (wrapper: ReturnType<typeof render>, label: string) => {
	const element = wrapper.findAll('label').find((entry) => entry.text() === label);

	return wrapper.find(`#${element!.attributes('for')}`);
};

const buttonNamed = (wrapper: ReturnType<typeof render>, name: string) => wrapper.findAll('button').find((entry) => entry.text().trim() === name)!;

afterEach(() => {
	vi.unstubAllGlobals();
	document.body.innerHTML = '';
});

describe('login helpers', () => {
	it('turns a brand colour into what a CSS variable wants', () => {
		expect(hexToRgb('#008aff')).toBe('0 138 255');
		expect(hexToRgb('008aff')).toBe('0 138 255');
		expect(hexToRgb('not a colour')).toBe('0 138 255');
		expect(hexToRgb('', '1 2 3')).toBe('1 2 3');
	});

	it('falls back to what the page already knew about the site', () => {
		const info = siteInfoFrom({}, { siteName: 'Loja', asideColor: '#112233' });

		expect(info.siteName).toBe('Loja');
		expect(info.asideColor).toBe('#112233');
		expect(info.asideGradientStart).toBe('#0070e0');
	});

	it('says what the server said went wrong, wherever it put it', () => {
		expect(errorFrom({ data: { error: 'Wrong password' } }, 'fallback')).toBe('Wrong password');
		expect(errorFrom({ data: { message: 'Too many tries' } }, 'fallback')).toBe('Too many tries');
		expect(errorFrom({ message: 'Nope' }, 'fallback')).toBe('Nope');
		expect(errorFrom(null, 'fallback')).toBe('fallback');
	});

	it('quotes the login image so its address cannot end the rule', () => {
		expect(asideBackground('https://site.test/a").jpg')).toContain('url("https://site.test/a\\").jpg")');
		expect(asideBackground()).toContain('linear-gradient');
	});
});

describe('login screen', () => {
	it('will not submit until there is something to submit', async () => {
		stubFetch({ success: true });
		const wrapper = render();
		const submit = buttonNamed(wrapper, 'Sign in');

		expect(submit.attributes('disabled')).toBeDefined();

		await field(wrapper, 'Username or email').setValue('maria');
		expect(submit.attributes('disabled')).toBeDefined();

		await field(wrapper, 'Password').setValue('something');
		expect(submit.attributes('disabled')).toBeUndefined();
	});

	it('sends the form fields to admin-ajax and shows what the server said when it refuses', async () => {
		const spy = stubFetch({ success: false, data: { error: 'Essa senha não confere.' } }, false);
		const wrapper = render();

		await field(wrapper, 'Username or email').setValue('maria');
		await field(wrapper, 'Password').setValue('wrong');
		await wrapper.find('form').trigger('submit');
		await flushPromises();

		const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
		const body = init.body as URLSearchParams;

		expect(url).toBe(config.ajaxUrl);
		expect(body.get('action')).toBe('flexify_dashboard_login');
		expect(body.get('username')).toBe('maria');
		expect(body.get('login_nonce')).toBe('nonce-1');
		expect(wrapper.find('[role="alert"]').text()).toContain('Essa senha não confere.');
	});

	it('switches to asking for a reset and carries the username over', async () => {
		stubFetch({ success: true });
		const wrapper = render();

		await field(wrapper, 'Username or email').setValue('maria');
		await buttonNamed(wrapper, 'I forgot my password').trigger('click');

		expect((field(wrapper, 'Username or email').element as HTMLInputElement).value).toBe('maria');
		expect(buttonNamed(wrapper, 'Send the link')).toBeDefined();
	});

	it('opens with the notice the page printed', () => {
		stubFetch({});
		const wrapper = render({ notice: { type: 'success', message: 'Sua sessão foi encerrada.' } });

		expect(wrapper.find('[role="status"]').text()).toContain('Sua sessão foi encerrada.');
	});
});

describe('brand panel', () => {
	it('fills the panel with the login image when the site set one', () => {
		stubFetch({});
		const wrapper = render({ loginImage: 'https://site.test/wp-content/uploads/loja.jpg' });

		expect((wrapper.find('aside').element as HTMLElement).style.background).toContain('loja.jpg');
	});

	it('draws the gradient and the grid when there is no image', () => {
		stubFetch({});
		const wrapper = render({ gridPatternUrl: 'https://site.test/grid.svg' });
		const aside = wrapper.find('aside');

		// The gradient itself is asideBackground()'s, checked above: happy-dom drops a `background`
		// that holds `var()`. Here, no photo means no darkening layer.
		expect(aside.find('.bg-gray-900\\/45').exists()).toBe(false);
		expect(aside.findAll('img[src="https://site.test/grid.svg"]')).toHaveLength(2);
	});
});
