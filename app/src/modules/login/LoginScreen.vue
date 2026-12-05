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
	<div class="fd:grid fd:min-h-dvh fd:w-full fd:font-sans fd:text-ui-text fd:lg:grid-cols-2" data-fd-component="login">
		<!-- Where the kit's tooltips render: this page has no PageShell to give them one. -->
		<div data-fd-portal class="fd:contents" />

		<aside class="fd:relative fd:hidden fd:items-center fd:overflow-hidden fd:lg:grid" :style="{ background: asideBackground(config.loginImage) }">
			<!-- The site's own photo, darkened so the name over it stays readable on any picture. -->
			<span v-if="config.loginImage" aria-hidden="true" class="fd:pointer-events-none fd:absolute fd:inset-0 fd:bg-gray-900/45" />
			<template v-else>
				<span aria-hidden="true" class="fd:pointer-events-none fd:absolute fd:-left-32 fd:top-1/4 fd:size-96 fd:rounded-full fd:opacity-40 fd:blur-3xl" style="background: rgb(var(--fd-login-glow))" />
				<template v-if="config.gridPatternUrl">
					<img :src="config.gridPatternUrl" alt="" aria-hidden="true" class="fd:pointer-events-none fd:absolute fd:end-0 fd:top-0 fd:w-full fd:max-w-md fd:opacity-50" />
					<img :src="config.gridPatternUrl" alt="" aria-hidden="true" class="fd:pointer-events-none fd:absolute fd:bottom-0 fd:start-0 fd:w-full fd:max-w-md fd:rotate-180 fd:opacity-50" />
				</template>
			</template>

			<div class="fd:relative fd:z-10 fd:mx-auto fd:flex fd:max-w-md fd:flex-col fd:items-center fd:gap-6 fd:p-12 fd:text-center fd:text-white">
				<img v-if="site.logoUrl" :src="site.logoUrl" alt="" aria-hidden="true" class="fd:max-h-20 fd:max-w-xs fd:object-contain" />
				<span v-else aria-hidden="true" class="fd:flex fd:size-20 fd:items-center fd:justify-center fd:rounded-2xl fd:bg-white/15 fd:text-title-sm fd:font-semibold">{{ initial }}</span>
				<p v-if="site.siteName" class="fd:text-title-xs fd:font-semibold">{{ site.siteName }}</p>
				<p v-if="site.siteDescription" class="fd:text-theme-sm fd:text-white/80">{{ site.siteDescription }}</p>
			</div>
		</aside>

		<main class="fd:flex fd:items-center fd:justify-center fd:bg-ui-surface fd:px-4 fd:py-10 fd:sm:p-6">
			<div class="fd:w-full fd:max-w-sm">
				<div class="fd:mb-8 fd:flex fd:flex-col fd:items-center fd:gap-3 fd:lg:hidden">
					<img v-if="site.siteLogoUrl || site.logoUrl" :src="site.siteLogoUrl || site.logoUrl" alt="" aria-hidden="true" class="fd:max-h-14 fd:object-contain" />
					<p v-if="site.siteName" class="fd:text-theme-lg fd:font-semibold">{{ site.siteName }}</p>
				</div>

				<h1 class="fd:mb-1 fd:text-theme-xl fd:font-semibold">{{ onLogin ? __('Sign in') : __('Reset your password') }}</h1>
				<p class="fd:mb-6 fd:text-theme-sm fd:text-ui-muted">{{ description }}</p>

				<Notice v-if="login.notice.value" :tone="login.notice.value.type === 'success' ? 'success' : 'info'" class="fd:mb-4">{{ login.notice.value.message }}</Notice>
				<Notice v-if="login.error.value" tone="error" class="fd:mb-4">{{ login.error.value }}</Notice>

				<WhatsappLogin v-if="whatsapp && config.whatsapp && onWhatsapp" :flow="whatsapp" :config="config.whatsapp" :can-send="login.captchaPassed.value" @password="show('password')">
					<template v-if="login.captchaOn" #captcha>
						<div>
							<div :ref="(element) => login.mountCaptcha(element as HTMLElement | null)" class="fd:min-h-[78px] fd:max-w-full" />
							<p v-if="login.captchaError.value" class="fd:mt-1 fd:text-theme-xs fd:text-ui-danger">{{ login.captchaError.value }}</p>
						</div>
					</template>
				</WhatsappLogin>

				<form v-else class="fd:flex fd:flex-col fd:gap-4" novalidate @submit.prevent="onSubmit">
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
						<div :ref="(element) => login.mountCaptcha(element as HTMLElement | null)" class="fd:min-h-[78px] fd:max-w-full" />
						<p v-if="login.captchaError.value" class="fd:mt-1 fd:text-theme-xs fd:text-ui-danger">{{ login.captchaError.value }}</p>
					</div>

					<Button type="submit" block size="lg" :loading="login.busy.value" :disabled="onLogin ? !login.canSubmit.value : !login.canRecover.value">
						{{ onLogin ? __('Sign in') : __('Send the link') }}
					</Button>
				</form>

				<Button v-if="whatsapp && onLogin && !onWhatsapp" variant="outline" block icon="whatsapp" class="fd:mt-4" @click="show('whatsapp')">
					{{ __('Sign in with WhatsApp') }}
				</Button>

				<Button v-if="!onWhatsapp" variant="ghost" block class="fd:mt-4" @click="onLogin ? login.showRecovery() : login.showLogin()">
					{{ onLogin ? __('I forgot my password') : __('Back to signing in') }}
				</Button>
			</div>
		</main>
	</div>
</template>
