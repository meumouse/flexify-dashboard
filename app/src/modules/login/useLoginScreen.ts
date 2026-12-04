import { computed, onBeforeUnmount, ref } from 'vue';
import { __ } from '@/core/i18n';
import { errorFrom, siteInfoFrom, type LoginConfig, type LoginNotice, type SiteInfo } from './login';

/**
 * The login screen's behaviour: signing in, asking for a password reset, the reCAPTCHA, and the
 * site's look, loaded after the page.
 *
 * It talks to admin-ajax with `fetch` instead of the REST client: the person using it is not signed
 * in, so there is no REST nonce of theirs, and the actions take form fields, not JSON.
 *
 * @param config What the page printed (`window.flexifyDashboardLoginConfig`).
 */
export function useLoginScreen(config: LoginConfig) {
	const screen = ref<'login' | 'recovery'>('login');
	const username = ref('');
	const password = ref('');
	const remember = ref(false);
	const recoveryLogin = ref('');
	const busy = ref(false);
	const error = ref('');
	const notice = ref<LoginNotice | null>(config.notice ?? null);
	const site = ref<SiteInfo>(siteInfoFrom({}, config));
	const siteLoading = ref(Boolean(config.siteInfoUrl));
	const captchaOn = Boolean(config.recaptchaEnabled);
	const captchaReady = ref(!captchaOn);
	const captchaToken = ref('');
	const captchaError = ref('');
	let captchaWidget: number | null = null;
	let captchaHolder: HTMLElement | null = null;
	let cancelled = false;

	// The site's own name and colours come from a tiny public route, so the page can be cached as
	// markup and still show what this site looks like now.
	if (config.siteInfoUrl) {
		fetch(config.siteInfoUrl, { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } })
			.then((response) => (response.ok ? response.json() : {}))
			.catch(() => ({}))
			.then((payload) => {
				if (!cancelled) {
					site.value = siteInfoFrom((payload ?? {}) as Partial<SiteInfo>, config);
					siteLoading.value = false;
				}
			});
	}

	onBeforeUnmount(() => (cancelled = true));

	const grecaptcha = () =>
		(window as unknown as { grecaptcha?: { render: (element: HTMLElement, options: Record<string, unknown>) => number; reset: (id: number) => void } }).grecaptcha;

	/**
	 * Draw the reCAPTCHA into its holder, once per holder: the password form and the WhatsApp form
	 * each have their own, and switching between them leaves the old widget behind with its element.
	 * Google's script is loaded by the page.
	 */
	function mountCaptcha(element: HTMLElement | null): void {
		if (!element || !captchaOn || !config.recaptchaSiteKey || element === captchaHolder) {
			return;
		}

		const api = grecaptcha();

		if (!api?.render) {
			captchaReady.value = false;

			return;
		}

		captchaHolder = element;
		captchaToken.value = '';
		captchaWidget = api.render(element, {
			sitekey: config.recaptchaSiteKey,
			theme: document.body.classList.contains('dark') ? 'dark' : 'light',
			callback: (token: string) => {
				captchaToken.value = token;
				captchaError.value = '';
				captchaReady.value = true;
			},
			'expired-callback': () => (captchaToken.value = ''),
			'error-callback': () => {
				captchaToken.value = '';
				captchaReady.value = false;
				captchaError.value = __('The reCAPTCHA could not be loaded.');
			},
		});

		captchaReady.value = true;
	}

	function resetCaptcha(): void {
		const api = grecaptcha();

		if (api && captchaWidget !== null) {
			api.reset(captchaWidget);
		}

		captchaToken.value = '';
	}

	async function post(action: string, fields: Record<string, string>, fallback: string): Promise<Record<string, string>> {
		const response = await fetch(config.ajaxUrl ?? config.restUrl ?? '', {
			method: 'POST',
			credentials: 'same-origin',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
			body: new URLSearchParams({ action, ...fields, g_recaptcha_response: captchaToken.value }),
		});

		const payload = await response.json().catch(() => ({}));

		if (!response.ok || !(payload as { success?: boolean })?.success) {
			throw new Error(errorFrom(payload, fallback));
		}

		return (payload as { data?: Record<string, string> }).data ?? {};
	}

	const captchaPassed = computed(() => !captchaOn || (captchaReady.value && Boolean(captchaToken.value)));
	const canSubmit = computed(() => !busy.value && username.value.trim().length > 0 && password.value.length > 0 && captchaPassed.value);
	const canRecover = computed(() => !busy.value && recoveryLogin.value.trim().length > 0 && captchaPassed.value);

	async function submit(): Promise<void> {
		if (!canSubmit.value) {
			return;
		}

		error.value = '';
		busy.value = true;

		try {
			const data = await post(
				config.loginAjaxAction ?? 'flexify_dashboard_login',
				{
					username: username.value.trim(),
					password: password.value,
					remember: remember.value ? '1' : '',
					redirect_to: config.redirectTo ?? '',
					login_nonce: config.loginNonce ?? '',
				},
				__('We could not sign you in. Check your details and try again.'),
			);

			window.location.assign(data.redirect_to || config.adminUrl || '/wp-admin/');
		} catch (failure) {
			error.value = (failure as Error).message;
			resetCaptcha();
		} finally {
			busy.value = false;
		}
	}

	async function submitRecovery(): Promise<void> {
		if (!canRecover.value) {
			return;
		}

		error.value = '';
		busy.value = true;

		try {
			const data = await post(
				config.lostPasswordAjaxAction ?? 'flexify_dashboard_lostpassword',
				{ user_login: recoveryLogin.value.trim(), lostpassword_nonce: config.lostPasswordNonce ?? '' },
				__('We could not start the password reset. Try again.'),
			);

			notice.value = { type: 'success', message: data.message || __('Check your email to carry on resetting your password.') };
			resetCaptcha();
			screen.value = 'login';
		} catch (failure) {
			error.value = (failure as Error).message;
			resetCaptcha();
		} finally {
			busy.value = false;
		}
	}

	function showLogin(): void {
		error.value = '';
		screen.value = 'login';
	}

	function showRecovery(): void {
		error.value = '';
		recoveryLogin.value = username.value.trim() || recoveryLogin.value;
		screen.value = 'recovery';
	}

	return {
		screen,
		username,
		password,
		remember,
		recoveryLogin,
		busy,
		error,
		notice,
		site,
		siteLoading,
		captchaOn,
		captchaError,
		captchaToken,
		captchaPassed,
		resetCaptcha,
		canSubmit,
		canRecover,
		mountCaptcha,
		showLogin,
		showRecovery,
		submit,
		submitRecovery,
	};
}
