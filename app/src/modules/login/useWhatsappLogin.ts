import { onBeforeUnmount, ref } from 'vue';
import { __ } from '@/core/i18n';
import { restFailure, type LoginConfig, type WhatsappCodeSent, type WhatsappLoginConfig } from './login';

/** What the flow needs from the screen's reCAPTCHA: asking for a code sends a message, so it is guarded. */
export interface WhatsappCaptcha {
	/** The token of a passed reCAPTCHA; empty when there is none (or no reCAPTCHA at all). */
	token: () => string;
	/** A token is good for one request: ask for a new one. */
	reset: () => void;
}

/**
 * Signing in with a code sent to the user's WhatsApp: the number, then the code.
 *
 * It talks to the REST API with `fetch` instead of the REST client, like the rest of the login
 * screen: nobody is signed in, so there is no REST nonce — the login screen's own nonce goes in the
 * body.
 *
 * @param whatsapp Where the code is asked for and checked.
 * @param config What the page printed (nonce, where to go after signing in).
 * @param captcha The screen's reCAPTCHA.
 */
export function useWhatsappLogin(whatsapp: WhatsappLoginConfig, config: LoginConfig, captcha: WhatsappCaptcha) {
	const step = ref<'phone' | 'code'>('phone');
	const phone = ref('');
	const code = ref('');
	const remember = ref(false);
	const busy = ref(false);
	/** What went wrong that belongs to no field. */
	const message = ref('');
	/** What went wrong with `phone` or `code`, shown under the field. */
	const errors = ref<Record<string, string>>({});
	const sent = ref<WhatsappCodeSent | null>(null);
	/** Seconds until another code can be asked for. */
	const wait = ref(0);
	let timer: ReturnType<typeof setInterval> | undefined;

	onBeforeUnmount(() => clearInterval(timer));

	function startCountdown(seconds: number): void {
		clearInterval(timer);
		wait.value = Math.max(0, Math.round(seconds));

		timer = setInterval(() => {
			wait.value = Math.max(0, wait.value - 1);

			if (wait.value === 0) {
				clearInterval(timer);
			}
		}, 1000);
	}

	async function post<T>(url: string, body: Record<string, unknown>, fallback: string): Promise<T> {
		const response = await fetch(url, {
			method: 'POST',
			credentials: 'same-origin',
			headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
			body: JSON.stringify({ ...body, login_nonce: config.loginNonce ?? '' }),
		});

		const payload = await response.json().catch(() => null);

		if (!response.ok) {
			throw restFailure(payload, fallback);
		}

		return payload as T;
	}

	function fail(reason: unknown, fallback: string): void {
		const failure = reason && typeof reason === 'object' && 'fields' in reason ? (reason as ReturnType<typeof restFailure>) : restFailure(null, fallback);

		message.value = failure.message;
		errors.value = failure.fields;

		// "We just sent you a code": the button waits as long as the server does.
		if (failure.retryAfter) {
			startCountdown(failure.retryAfter);
		}
	}

	/**
	 * Ask for a code, the first one or another.
	 *
	 * @returns Whether a code was sent; the screen then moves the focus to the code.
	 */
	async function requestCode(): Promise<boolean> {
		if (busy.value || !phone.value) {
			return false;
		}

		busy.value = true;
		message.value = '';
		errors.value = {};

		try {
			sent.value = await post<WhatsappCodeSent>(
				whatsapp.requestUrl,
				{ phone: phone.value, g_recaptcha_response: captcha.token() },
				__('We could not send the code. Try again or sign in with your password.'),
			);
			code.value = '';
			step.value = 'code';
			startCountdown(sent.value.resend_in);

			return true;
		} catch (reason) {
			fail(reason, __('We could not send the code. Try again or sign in with your password.'));

			return false;
		} finally {
			captcha.reset();
			busy.value = false;
		}
	}

	/**
	 * Sign in with the code typed. Leaves the page when the code is right.
	 *
	 * @param typed The code; defaults to the model, which is a tick behind the boxes' own event.
	 * @returns Whether the code was accepted; the screen puts the focus back on the boxes when not.
	 */
	async function verify(typed: string = code.value): Promise<boolean> {
		if (busy.value || !typed) {
			return false;
		}

		busy.value = true;
		message.value = '';
		errors.value = {};

		try {
			const data = await post<{ redirect_to?: string }>(
				whatsapp.verifyUrl,
				{ phone: phone.value, code: typed, remember: remember.value, redirect_to: config.redirectTo ?? '' },
				__('We could not sign you in. Ask for a new code and try again.'),
			);

			// `busy` stays on: the page is leaving, and a second submit would spend the code twice.
			window.location.assign(data.redirect_to || config.adminUrl || '/wp-admin/');

			return true;
		} catch (reason) {
			code.value = '';
			busy.value = false;
			fail(reason, __('We could not sign you in. Ask for a new code and try again.'));

			return false;
		}
	}

	/** Back to the number, to fix it. */
	function changeNumber(): void {
		code.value = '';
		message.value = '';
		errors.value = {};
		step.value = 'phone';
	}

	return { step, phone, code, remember, busy, message, errors, sent, wait, requestCode, verify, changeNumber };
}

/** The WhatsApp flow, as the form that draws it receives it. */
export type WhatsappLoginFlow = ReturnType<typeof useWhatsappLogin>;
