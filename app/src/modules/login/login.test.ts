import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import LoginScreen from './LoginScreen.vue';
import { asideBackground, countdown, errorFrom, hexToRgb, restFailure, siteInfoFrom, type LoginConfig } from './login';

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

/**
 * The number field without intl-tel-input, which loads its data and stylesheet from the network of
 * a real page: here it is a plain field that hands over what was typed.
 */
const PhoneInput = defineComponent({
	props: { modelValue: { type: String, default: '' } },
	emits: ['update:modelValue'],
	setup(props, { emit }) {
		return () => h('input', { 'data-test': 'phone', value: props.modelValue, onInput: (event: Event) => emit('update:modelValue', (event.target as HTMLInputElement).value) });
	},
});

const render = (overrides: LoginConfig = {}) =>
	mount(LoginScreen, { props: { config: { ...config, ...overrides } }, attachTo: document.body, global: { stubs: { PhoneInput } } });

const whatsapp = {
	requestUrl: 'https://site.test/wp-json/flexify-dashboard/v1/login/whatsapp/request-code',
	verifyUrl: 'https://site.test/wp-json/flexify-dashboard/v1/login/whatsapp/verify-code',
	defaultCountry: 'BR',
	codeLength: 6,
};

/** Answer each request in turn: `[status, body]`. */
const stubAnswers = (...answers: [number, unknown][]) => {
	const spy = vi.fn(async () => {
		const [status, body] = answers.shift() ?? [200, {}];

		return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
	});

	vi.stubGlobal('fetch', spy);

	return spy;
};

const sentBody = (spy: ReturnType<typeof stubAnswers>, call: number) => {
	const [url, init] = spy.mock.calls[call] as unknown as [string, RequestInit];

	return { url, body: JSON.parse(init.body as string) as Record<string, unknown> };
};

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

describe('rest refusals', () => {
	it('puts a field error under its field and leaves the notice empty', () => {
		const failure = restFailure({ message: 'Wrong code', data: { status: 422, fields: { code: 'Wrong code' } } }, 'fallback');

		expect(failure.fields).toEqual({ code: 'Wrong code' });
		expect(failure.message).toBe('');
	});

	it('keeps the wait of a 429 and says something when the server said nothing', () => {
		expect(restFailure({ message: 'Wait', data: { retry_after: 42.4 } }, 'fallback')).toEqual({ message: 'Wait', fields: {}, retryAfter: 42 });
		expect(restFailure(null, 'fallback')).toEqual({ message: 'fallback', fields: {}, retryAfter: 0 });
	});

	it('shows the wait as minutes and seconds', () => {
		expect(countdown(45)).toBe('0:45');
		expect(countdown(125)).toBe('2:05');
		expect(countdown(-3)).toBe('0:00');
	});
});

describe('signing in with whatsapp', () => {
	const sent = { phone: '+5511•••••••01', expires_in: 300, resend_in: 60, code_length: 6 };

	it('is not offered when the page did not say where to ask for a code', () => {
		stubFetch({});
		const wrapper = render();

		expect(wrapper.findAll('button').some((entry) => entry.text().includes('WhatsApp'))).toBe(false);
	});

	it('asks for a code with the number and the login nonce, then for the code', async () => {
		const spy = stubAnswers([200, sent]);
		const wrapper = render({ whatsapp });

		await buttonNamed(wrapper, 'Sign in with WhatsApp').trigger('click');
		expect(buttonNamed(wrapper, 'Send code').attributes('disabled')).toBeDefined();

		await wrapper.find('[data-test="phone"]').setValue('+5511960000001');
		await wrapper.find('form').trigger('submit');
		await flushPromises();

		expect(sentBody(spy, 0)).toEqual({ url: whatsapp.requestUrl, body: { phone: '+5511960000001', g_recaptcha_response: '', login_nonce: 'nonce-1' } });
		expect(wrapper.text()).toContain('Enter the 6-digit code we sent to the WhatsApp +5511•••••••01.');
		expect(buttonNamed(wrapper, 'Resend code in 1:00').attributes('disabled')).toBeDefined();
	});

	it('says what is wrong with the number under the field and stays on it', async () => {
		stubAnswers([422, { message: 'This number cannot be used to sign in.', data: { fields: { phone: 'This number cannot be used to sign in.' } } }]);
		const wrapper = render({ whatsapp });

		await buttonNamed(wrapper, 'Sign in with WhatsApp').trigger('click');
		await wrapper.find('[data-test="phone"]').setValue('+5511960009999');
		await wrapper.find('form').trigger('submit');
		await flushPromises();

		expect(wrapper.find('[data-fd-step="phone"]').text()).toContain('This number cannot be used to sign in.');
		expect(wrapper.find('[role="alert"]').exists()).toBe(false);
	});

	it('sends the code once every digit is in, and clears it when it is wrong', async () => {
		const spy = stubAnswers([200, sent], [422, { message: 'Wrong', data: { fields: { code: 'This code is wrong or has expired.' } } }]);
		const wrapper = render({ whatsapp });

		await buttonNamed(wrapper, 'Sign in with WhatsApp').trigger('click');
		await wrapper.find('[data-test="phone"]').setValue('+5511960000001');
		await wrapper.find('form').trigger('submit');
		await flushPromises();

		const code = wrapper.find('input[autocomplete="one-time-code"]');

		await code.setValue('123456');
		await flushPromises();

		expect(sentBody(spy, 1)).toEqual({
			url: whatsapp.verifyUrl,
			body: { phone: '+5511960000001', code: '123456', remember: false, redirect_to: '/wp-admin/', login_nonce: 'nonce-1' },
		});
		expect(wrapper.text()).toContain('This code is wrong or has expired.');
		expect((code.element as HTMLInputElement).value).toBe('');
	});

	it('goes back to the password form', async () => {
		stubFetch({});
		const wrapper = render({ whatsapp });

		await buttonNamed(wrapper, 'Sign in with WhatsApp').trigger('click');
		await buttonNamed(wrapper, 'Sign in with your password').trigger('click');

		expect(field(wrapper, 'Password').exists()).toBe(true);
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
		expect(aside.find('.fd\\:bg-gray-900\\/45').exists()).toBe(false);
		expect(aside.findAll('img[src="https://site.test/grid.svg"]')).toHaveLength(2);
	});
});
