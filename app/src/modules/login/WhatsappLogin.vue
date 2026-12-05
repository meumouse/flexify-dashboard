<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import Checkbox from '@/ui/Checkbox.vue';
import FormField from '@/ui/FormField.vue';
import Notice from '@/ui/Notice.vue';
import OtpInput from '@/ui/OtpInput.vue';
import PhoneInput from '@/ui/PhoneInput.vue';
import { countdown, type WhatsappLoginConfig } from './login';
import type { WhatsappLoginFlow } from './useWhatsappLogin';

/**
 * Signing in with WhatsApp, drawn: the user types their number, Joinotify sends a code to it, and
 * the code signs them in. Two steps in one place; `password` asks the screen for the password form.
 *
 * The `captcha` slot is where the screen puts its reCAPTCHA, on the step that sends a message.
 */
const props = defineProps<{
	flow: WhatsappLoginFlow;
	config: WhatsappLoginConfig;
	/** Whether the number may be sent: false while the reCAPTCHA is on and not passed. */
	canSend?: boolean;
}>();

const emit = defineEmits<{
	/** The user would rather type their password. */
	password: [];
}>();

const otp = ref<InstanceType<typeof OtpInput> | null>(null);
const codeLength = computed(() => props.flow.sent.value?.code_length ?? props.config.codeLength ?? 6);

const sentTo = computed(() =>
	/* translators: 1: number of digits, 2: masked phone number */
	sprintf(__('Enter the %1$d-digit code we sent to the WhatsApp %2$s.'), codeLength.value, props.flow.sent.value?.phone ?? ''),
);

const resendLabel = computed(() =>
	props.flow.wait.value === 0
		? __('Resend code')
		: /* translators: %s: time left, e.g. 0:45 */
			sprintf(__('Resend code in %s'), countdown(props.flow.wait.value)),
);

/** The boxes are disabled while busy, so the focus moves only once they are back. */
async function focusCode(): Promise<void> {
	await nextTick();
	otp.value?.focus();
}

async function send(): Promise<void> {
	// A reCAPTCHA token is spent by the code already sent, and the widget lives on the number step:
	// asking for another code goes back there, with the number still filled in.
	if (props.canSend === false) {
		props.flow.changeNumber();

		return;
	}

	if (await props.flow.requestCode()) {
		await focusCode();
	}
}

async function verify(code?: string): Promise<void> {
	if (!(await props.flow.verify(code))) {
		await focusCode();
	}
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-4" data-fd-component="whatsapp-login" :data-fd-step="flow.step.value">
		<Notice v-if="flow.message.value" tone="error">{{ flow.message.value }}</Notice>

		<form v-if="flow.step.value === 'phone'" class="fd:flex fd:flex-col fd:gap-4" novalidate @submit.prevent="send">
			<FormField :label="__('WhatsApp')" :hint="__('Use the WhatsApp number saved in your profile.')" :error="flow.errors.value.phone">
				<PhoneInput v-model="flow.phone.value" :default-country="config.defaultCountry" size="lg" />
			</FormField>
			<slot name="captcha" />
			<Button type="submit" block size="lg" icon="whatsapp" :loading="flow.busy.value" :disabled="!flow.phone.value || canSend === false">
				{{ __('Send code') }}
			</Button>
		</form>

		<form v-else class="fd:flex fd:flex-col fd:gap-4" novalidate @submit.prevent="verify()">
			<p class="fd:text-theme-sm fd:text-ui-muted" aria-live="polite">{{ sentTo }}</p>
			<FormField :label="__('Verification code')" :error="flow.errors.value.code">
				<OtpInput ref="otp" v-model="flow.code.value" :length="codeLength" size="lg" :disabled="flow.busy.value" @complete="verify" />
			</FormField>
			<Checkbox v-model="flow.remember.value" :label="__('Keep me signed in')" />
			<Button type="submit" block size="lg" :loading="flow.busy.value" :disabled="flow.code.value.length < codeLength">
				{{ __('Sign in') }}
			</Button>
			<div class="fd:flex fd:flex-wrap fd:items-center fd:justify-center fd:gap-2">
				<Button variant="ghost" size="sm" class="fd:max-sm:h-11" :disabled="flow.wait.value > 0 || flow.busy.value" @click="send">{{ resendLabel }}</Button>
				<Button variant="ghost" size="sm" class="fd:max-sm:h-11" :disabled="flow.busy.value" @click="flow.changeNumber()">{{ __('Change number') }}</Button>
			</div>
		</form>

		<Button variant="outline" block icon="key" @click="emit('password')">{{ __('Sign in with your password') }}</Button>
	</div>
</template>
