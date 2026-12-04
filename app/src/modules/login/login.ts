/**
 * What the login screen knows before anyone signs in, and the small rules it follows, apart from how
 * it is drawn: where its data comes from, how a brand colour becomes a CSS variable, and what to say
 * when the server refuses.
 */

/** What `Login::get_login_app_config()` prints as `window.flexifyDashboardLoginConfig`. */
export interface LoginConfig {
	ajaxUrl?: string;
	restUrl?: string;
	loginAjaxAction?: string;
	lostPasswordAjaxAction?: string;
	loginNonce?: string;
	lostPasswordNonce?: string;
	redirectTo?: string;
	adminUrl?: string;
	siteInfoUrl?: string;
	siteName?: string;
	siteDescription?: string;
	logoUrl?: string;
	authLogoUrl?: string;
	asideLogoUrl?: string;
	siteLogoUrl?: string;
	asideColor?: string;
	asideGradientStart?: string;
	asideGradientEnd?: string;
	asideGlowColor?: string;
	/** The `login_image` setting: fills the brand panel when set. */
	loginImage?: string;
	/** Square grid drawn faintly over the brand panel's gradient. */
	gridPatternUrl?: string;
	recaptchaEnabled?: boolean;
	recaptchaSiteKey?: string;
	notice?: LoginNotice | null;
	/** Signing in with a WhatsApp code; absent while the site does not offer it or Joinotify cannot send. */
	whatsapp?: WhatsappLoginConfig | null;
}

/** What `WhatsappLogin::login_config()` prints: where the code is asked for and checked. */
export interface WhatsappLoginConfig {
	requestUrl: string;
	verifyUrl: string;
	/** ISO code of the country the number field opens on. */
	defaultCountry?: string;
	codeLength?: number;
}

/** What the server answers after sending a code. */
export interface WhatsappCodeSent {
	/** The number the code went to, with its middle digits hidden. */
	phone: string;
	expires_in: number;
	/** Seconds before another code can be asked for. */
	resend_in: number;
	code_length: number;
}

/** A refusal of the REST API, split into what goes under a field and what goes in the notice. */
export interface RestFailure {
	message: string;
	/** Field name to message; when there is one, the notice stays empty. */
	fields: Record<string, string>;
	/** Seconds to wait, on a 429; 0 otherwise. */
	retryAfter: number;
}

/** A message the page opens with (signed out, password reset). */
export interface LoginNotice {
	type: string;
	message: string;
}

/** The site's name, logo and colours, from the public `login/site-info` route or the page. */
export interface SiteInfo {
	siteName: string;
	siteDescription: string;
	logoUrl: string;
	siteLogoUrl: string;
	asideColor: string;
	asideGradientStart: string;
	asideGradientEnd: string;
	asideGlowColor: string;
}

/**
 * What the site looks like: what the public route answered, falling back to what the page printed,
 * falling back to the plugin's own blue.
 *
 * @param payload The `login/site-info` answer, possibly empty.
 * @param config What the page printed.
 */
export function siteInfoFrom(payload: Partial<SiteInfo>, config: LoginConfig): SiteInfo {
	return {
		siteName: payload.siteName || config.siteName || '',
		siteDescription: payload.siteDescription || config.siteDescription || '',
		logoUrl: payload.logoUrl || config.asideLogoUrl || config.authLogoUrl || config.logoUrl || '',
		siteLogoUrl: payload.siteLogoUrl || config.siteLogoUrl || '',
		asideColor: payload.asideColor || config.asideColor || '#008aff',
		asideGradientStart: payload.asideGradientStart || config.asideGradientStart || '#0070e0',
		asideGradientEnd: payload.asideGradientEnd || config.asideGradientEnd || '#002f73',
		asideGlowColor: payload.asideGlowColor || config.asideGlowColor || '#1392ff',
	};
}

/**
 * A hex colour as the three numbers a CSS variable used in `rgb(var(--x))` wants.
 *
 * @param hex e.g. `#008aff`.
 * @param fallback What to use when it is not a six-digit hex colour.
 */
export function hexToRgb(hex: string, fallback = '0 138 255'): string {
	const value = typeof hex === 'string' ? hex.trim().replace('#', '') : '';

	if (!/^[0-9a-fA-F]{6}$/.test(value)) {
		return fallback;
	}

	return [0, 2, 4].map((start) => Number.parseInt(value.slice(start, start + 2), 16)).join(' ');
}

/**
 * What the server said went wrong, wherever admin-ajax put it, or a sentence of our own.
 *
 * @param payload The parsed answer.
 * @param fallback What to say when it said nothing.
 */
export function errorFrom(payload: unknown, fallback: string): string {
	const body = payload as { data?: { error?: string; message?: string }; message?: string } | null;

	return body?.data?.error || body?.data?.message || body?.message || fallback;
}

/**
 * A REST refusal (`{ message, data: { fields, retry_after } }`) as the screen shows it.
 *
 * @param payload The parsed answer.
 * @param fallback What to say when it said nothing.
 */
export function restFailure(payload: unknown, fallback: string): RestFailure {
	const body = payload as { message?: string; data?: { fields?: Record<string, string>; retry_after?: number } } | null;
	const fields = body?.data?.fields && typeof body.data.fields === 'object' ? body.data.fields : {};
	const retryAfter = Number(body?.data?.retry_after);

	return {
		message: Object.keys(fields).length ? '' : body?.message || fallback,
		fields,
		retryAfter: Number.isFinite(retryAfter) && retryAfter > 0 ? Math.round(retryAfter) : 0,
	};
}

/**
 * Seconds as the countdown of "Resend code" shows them.
 *
 * @param seconds e.g. `45`.
 * @returns e.g. `0:45`.
 */
export function countdown(seconds: number): string {
	const left = Math.max(0, Math.round(seconds));

	return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

/**
 * The background of the brand panel: the site's photo when it set one, the gradient of its colours
 * otherwise. The address is quoted and escaped as a CSS string, so a quote in it cannot end the rule.
 *
 * @param loginImage The `login_image` setting.
 */
export function asideBackground(loginImage?: string): string {
	return loginImage
		? `center / cover no-repeat url(${JSON.stringify(loginImage)})`
		: 'linear-gradient(135deg, rgb(var(--fd-login-gradient-start)) 0%, rgb(var(--fd-login-gradient-end)) 100%)';
}
