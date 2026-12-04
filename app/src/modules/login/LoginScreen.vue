<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import Checkbox from '@/ui/Checkbox.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Notice from '@/ui/Notice.vue';
import PasswordInput from '@/ui/PasswordInput.vue';
import WhatsappLogin from './WhatsappLogin.vue';
import { asideBackground, hexToRgb, type LoginConfig } from './login';
import { useLoginScreen } from './useLoginScreen';
import { useWhatsappLogin } from './useWhatsappLogin';

/**
 * The login screen the plugin puts in place of the WordPress one, on wp-login.php.
 *
 * It runs for somebody who is not signed in, so it uses no part of the admin: no shell, no REST
 * nonce, no boot data. Below 1024px the brand panel gives way to the site's name over the form.
 */
const props = defineProps<{ config: LoginConfig }>();

const login = useLoginScreen(props.config);
const site = computed(() => login.site.value);
const onLogin = computed(() => login.screen.value === 'login');
const initial = computed(() => (site.value.siteName || 'A').charAt(0).toUpperCase());

/** Signing in with a WhatsApp code, when the site offers it. The password form is what opens. */
const whatsapp = props.config.whatsapp
	? useWhatsappLogin(props.config.whatsapp, props.config, { token: () => login.captchaToken.value, reset: login.resetCaptcha })
	: null;
const method = ref<'password' | 'whatsapp'>('password');
const onWhatsapp = computed(() => Boolean(whatsapp) && onLogin.value && method.value === 'whatsapp');

const description = computed(() => {
	if (!onLogin.value) {
		return __('Tell us your username or email and we will send you a link.');
	}

	if (!onWhatsapp.value) {
		return __('Enter your details to carry on.');
	}

	// Once the code is sent, the form itself says where it went.
	return whatsapp?.step.value === 'code'
		? ''
		: /* translators: %d: number of digits of the code */
			sprintf(__('Sign in with your WhatsApp: we send you a %d-digit code.'), props.config.whatsapp?.codeLength ?? 6);
});

function show(next: 'password' | 'whatsapp'): void {
	login.error.value = '';
	method.value = next;
}

// The brand colours decide what this page looks like, and they may arrive after it loads.
watchEffect(() => {
	const root = document.documentElement.style;

	root.setProperty('--fd-login-accent', hexToRgb(site.value.asideColor));
	root.setProperty('--fd-login-gradient-start', hexToRgb(site.value.asideGradientStart, '0 112 224'));
	root.setProperty('--fd-login-gradient-end', hexToRgb(site.value.asideGradientEnd, '0 47 115'));
	root.setProperty('--fd-login-glow', hexToRgb(site.value.asideGlowColor, '19 146 255'));
});

function onSubmit(): void {
	if (onLogin.value) {
		login.submit();
	} else {
		login.submitRecovery();
	}
}
</script>

<template>
	<div class="grid min-h-dvh w-full font-sans text-ui-text lg:grid-cols-2" data-fd-component="login">
		<!-- Where the kit's tooltips render: this page has no PageShell to give them one. -->
		<div data-fd-portal class="contents" />

		<aside class="relative hidden items-center overflow-hidden lg:grid" :style="{ background: asideBackground(config.loginImage) }">
			<!-- The site's own photo, darkened so the name over it stays readable on any picture. -->
			<span v-if="config.loginImage" aria-hidden="true" class="pointer-events-none absolute inset-0 bg-gray-900/45" />
			<template v-else>
				<span aria-hidden="true" class="pointer-events-none absolute -left-32 top-1/4 size-96 rounded-full opacity-40 blur-3xl" style="background: rgb(var(--fd-login-glow))" />
				<template v-if="config.gridPatternUrl">
					<img :src="config.gridPatternUrl" alt="" aria-hidden="true" class="pointer-events-none absolute end-0 top-0 w-full max-w-md opacity-50" />
					<img :src="config.gridPatternUrl" alt="" aria-hidden="true" class="pointer-events-none absolute bottom-0 start-0 w-full max-w-md rotate-180 opacity-50" />
				</template>
			</template>

			<div class="relative z-10 mx-auto flex max-w-md flex-col items-center gap-6 p-12 text-center text-white">
				<img v-if="site.logoUrl" :src="site.logoUrl" alt="" aria-hidden="true" class="max-h-20 max-w-xs object-contain" />
				<span v-else aria-hidden="true" class="flex size-20 items-center justify-center rounded-2xl bg-white/15 text-title-sm font-semibold">{{ initial }}</span>
				<p v-if="site.siteName" class="text-title-xs font-semibold">{{ site.siteName }}</p>
				<p v-if="site.siteDescription" class="text-theme-sm text-white/80">{{ site.siteDescription }}</p>
			</div>
		</aside>

		<main class="flex items-center justify-center bg-ui-surface px-4 py-10 sm:p-6">
			<div class="w-full max-w-sm">
				<div class="mb-8 flex flex-col items-center gap-3 lg:hidden">
					<img v-if="site.siteLogoUrl || site.logoUrl" :src="site.siteLogoUrl || site.logoUrl" alt="" aria-hidden="true" class="max-h-14 object-contain" />
					<p v-if="site.siteName" class="text-theme-lg font-semibold">{{ site.siteName }}</p>
				</div>

				<h1 class="mb-1 text-theme-xl font-semibold">{{ onLogin ? __('Sign in') : __('Reset your password') }}</h1>
				<p class="mb-6 text-theme-sm text-ui-muted">{{ description }}</p>

				<Notice v-if="login.notice.value" :tone="login.notice.value.type === 'success' ? 'success' : 'info'" class="mb-4">{{ login.notice.value.message }}</Notice>
				<Notice v-if="login.error.value" tone="error" class="mb-4">{{ login.error.value }}</Notice>

				<WhatsappLogin v-if="whatsapp && config.whatsapp && onWhatsapp" :flow="whatsapp" :config="config.whatsapp" :can-send="login.captchaPassed.value" @password="show('password')">
					<template v-if="login.captchaOn" #captcha>
						<div>
							<div :ref="(element) => login.mountCaptcha(element as HTMLElement | null)" class="min-h-[78px] max-w-full" />
							<p v-if="login.captchaError.value" class="mt-1 text-theme-xs text-ui-danger">{{ login.captchaError.value }}</p>
						</div>
					</template>
				</WhatsappLogin>

				<form v-else class="flex flex-col gap-4" novalidate @submit.prevent="onSubmit">
					<template v-if="onLogin">
						<FormField :label="__('Username or email')">
							<Input v-model="login.username.value" name="log" autocomplete="username" autocapitalize="none" :spellcheck="false" autofocus />
						</FormField>
						<FormField :label="__('Password')">
							<PasswordInput v-model="login.password.value" name="pwd" autocomplete="current-password" />
						</FormField>
						<Checkbox v-model="login.remember.value" :label="__('Keep me signed in')" />
					</template>

					<FormField v-else :label="__('Username or email')">
						<Input v-model="login.recoveryLogin.value" name="user_login" autocomplete="username" autocapitalize="none" :spellcheck="false" autofocus />
					</FormField>

					<div v-if="login.captchaOn">
						<div :ref="(element) => login.mountCaptcha(element as HTMLElement | null)" class="min-h-[78px] max-w-full" />
						<p v-if="login.captchaError.value" class="mt-1 text-theme-xs text-ui-danger">{{ login.captchaError.value }}</p>
					</div>

					<Button type="submit" block size="lg" :loading="login.busy.value" :disabled="onLogin ? !login.canSubmit.value : !login.canRecover.value">
						{{ onLogin ? __('Sign in') : __('Send the link') }}
					</Button>
				</form>

				<Button v-if="whatsapp && onLogin && !onWhatsapp" variant="outline" block icon="whatsapp" class="mt-4" @click="show('whatsapp')">
					{{ __('Sign in with WhatsApp') }}
				</Button>

				<Button v-if="!onWhatsapp" variant="ghost" block class="mt-4" @click="onLogin ? login.showRecovery() : login.showLogin()">
					{{ onLogin ? __('I forgot my password') : __('Back to signing in') }}
				</Button>
			</div>
		</main>
	</div>
</template>
