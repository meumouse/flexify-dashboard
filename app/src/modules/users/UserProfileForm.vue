<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import Checkbox from '@/ui/Checkbox.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import PhoneInput from '@/ui/PhoneInput.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Textarea from '@/ui/Textarea.vue';
import ProfileSection from './ProfileSection.vue';
import { useRoles, useUserMutations, type User } from './api';
import { usersScreen } from './screen';

/**
 * Who the user is: name, how to reach them, the language they read the admin in and their roles.
 * Read in a card; "Edit" opens the form, and all of it is saved in one request.
 */

const props = defineProps<{
	user: User;
	/** The user is editing themself: their roles are not theirs to change. */
	self?: boolean;
}>();

const screen = usersScreen();

const { save } = useUserMutations();
const roles = useRoles();

const open = ref(false);
/** Whether the phone typed is a real number; null while the field is empty or still loading. */
const phoneValid = ref<boolean | null>(null);
const phoneError = ref('');

/** What the form starts from. First and last name are top-level fields of `context=edit`. */
const fromUser = (user: User) => ({
	name: user.name,
	email: user.email,
	url: user.url,
	description: user.description,
	first_name: user.first_name ?? '',
	last_name: user.last_name ?? '',
	phone: user.phone ?? '',
	roles: [...user.roles],
	locale: user.locale ?? '',
});

const form = reactive(fromUser(props.user));

// The form starts from what is on file each time it opens: what was typed and cancelled is gone.
watch(open, (isOpen) => {
	if (isOpen) {
		Object.assign(form, fromUser(props.user));
		phoneError.value = '';
	}
});

const hasLocales = computed(() => screen.locales.length > 2);
const roleNames = computed(() => props.user.roles.map((slug) => roles.data.value?.find((role) => role.slug === slug)?.name ?? slug).join(', '));

const items = computed(() => [
	{ label: __('First name'), value: props.user.first_name || null },
	{ label: __('Last name'), value: props.user.last_name || null },
	{ label: __('Display name'), value: htmlToText(props.user.name) || null },
	{ label: __('Email'), value: props.user.email || null },
	{ label: __('Phone'), value: props.user.phone || null },
	{ label: __('Website'), value: props.user.url || null },
	...(hasLocales.value ? [{ label: __('Language'), value: screen.locales.find((locale) => locale.value === (props.user.locale ?? ''))?.label ?? null }] : []),
	{ label: __('Roles'), value: roleNames.value || null },
	{ label: __('Biography'), value: props.user.description || null },
]);

function toggleRole(slug: string, checked: boolean): void {
	form.roles = checked ? [...form.roles, slug] : form.roles.filter((role) => role !== slug);
}

async function submit(): Promise<void> {
	// A number the library calls wrong would be refused by the server too, with less to go on.
	if (form.phone !== '' && phoneValid.value === false) {
		phoneError.value = __('Enter a valid phone number, with the country code.');

		return;
	}

	phoneError.value = '';

	// The REST API refuses `roles` from someone who may not promote users, even unchanged.
	const { roles: chosen, ...profile } = form;

	try {
		await save.mutateAsync({ id: props.user.id, data: props.self ? profile : { ...profile, roles: chosen } });
		open.value = false;
	} catch {
		// The mutation says what went wrong; the form stays open with what was typed.
	}
}
</script>

<template>
	<ProfileSection
		v-model:open="open"
		:title="__('Personal information')"
		:items="items"
		:edit-title="__('Edit personal information')"
		:edit-description="__('Update the details to keep this profile up to date.')"
		form-id="fd-user-profile"
		:saving="save.isLoading.value"
		data-testid="user-profile"
		@submit="submit"
	>
		<FormField :label="__('First name')">
			<Input v-model="form.first_name" autocomplete="off" />
		</FormField>
		<FormField :label="__('Last name')">
			<Input v-model="form.last_name" autocomplete="off" />
		</FormField>
		<FormField :label="__('Display name')">
			<Input v-model="form.name" autocomplete="off" />
		</FormField>
		<FormField :label="__('Email')">
			<Input v-model="form.email" type="email" autocomplete="off" />
		</FormField>
		<FormField :label="__('Phone')" :error="phoneError">
			<!-- A landline is a phone too: only WhatsApp needs a mobile number. -->
			<PhoneInput v-model="form.phone" v-model:valid="phoneValid" :default-country="screen.default_country" :mobile-only="false" autocomplete="off" name="user_phone" />
		</FormField>
		<FormField :label="__('Website')">
			<Input v-model="form.url" type="url" />
		</FormField>
		<FormField v-if="hasLocales" :label="__('Language')" :hint="__('The language this user reads the admin in.')" class="fd:sm:col-span-2">
			<Select v-model="form.locale" :options="screen.locales" />
		</FormField>
		<FormField :label="__('Biography')" class="fd:sm:col-span-2">
			<Textarea v-model="form.description" :rows="4" />
		</FormField>
		<FormField v-if="!self" :label="__('Roles')" group class="fd:sm:col-span-2">
			<Skeleton v-if="roles.isPending.value" :lines="3" />
			<div v-else class="fd:grid fd:gap-3 fd:sm:grid-cols-2">
				<Checkbox
					v-for="role in roles.data.value ?? []"
					:key="role.slug"
					:model-value="form.roles.includes(role.slug)"
					:label="role.name"
					@update:model-value="(checked: boolean) => toggleRole(role.slug, checked)"
				/>
			</div>
		</FormField>
	</ProfileSection>
</template>
