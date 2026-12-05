<script setup lang="ts">
import { computed, reactive, watch } from 'vue';
import { __ } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Textarea from '@/ui/Textarea.vue';
import Select from '@/ui/Select.vue';
import { useRoles, useUserMutations, type User } from './api';
import { usersScreen } from './screen';
import { useUnsavedChanges } from '@/composables/useUnsavedChanges';

/** The profile of a user and their roles, saved together. */

const props = defineProps<{
	user: User;
	/** The user is editing themself: their roles are not theirs to change. */
	self?: boolean;
}>();

const screen = usersScreen();

const { save } = useUserMutations();
const roles = useRoles();

/** What the form starts from. First and last name are top-level fields of `context=edit`. */
const fromUser = (user: User) => ({
	name: user.name,
	email: user.email,
	url: user.url,
	description: user.description,
	first_name: user.first_name ?? '',
	last_name: user.last_name ?? '',
	roles: [...user.roles],
	locale: user.locale ?? '',
});

const form = reactive(fromUser(props.user));

// A save (or another tab) brings a fresh user: the form follows it.
watch(
	() => props.user,
	(user) => Object.assign(form, fromUser(user)),
);

const dirty = computed(() => JSON.stringify(form) !== JSON.stringify(fromUser(props.user)));

useUnsavedChanges(dirty, { confirmRouteLeave: false });

function toggleRole(slug: string, checked: boolean): void {
	form.roles = checked ? [...form.roles, slug] : form.roles.filter((role) => role !== slug);
}

function submit(): void {
	// The REST API refuses `roles` from someone who may not promote users, even unchanged.
	const { roles: chosen, ...profile } = form;

	save.mutate({ id: props.user.id, data: props.self ? profile : { ...profile, roles: chosen } });
}
</script>

<template>
	<div class="fd:grid fd:gap-6 fd:lg:grid-cols-3">
		<Card :title="__('Profile')" :class="self ? 'fd:lg:col-span-3' : 'fd:lg:col-span-2'">
			<form id="fd-user-profile" class="fd:grid fd:gap-4 fd:sm:grid-cols-2" @submit.prevent="dirty && submit()">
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
				<FormField :label="__('Website')">
					<Input v-model="form.url" type="url" />
				</FormField>
				<FormField v-if="screen.locales.length > 2" :label="__('Language')" :hint="__('The language this user reads the admin in.')">
					<Select v-model="form.locale" :options="screen.locales" />
				</FormField>
				<FormField :label="__('Biography')" class="fd:sm:col-span-2">
					<Textarea v-model="form.description" :rows="4" />
				</FormField>
			</form>

			<template #footer>
				<Button type="submit" form="fd-user-profile" icon="save" :loading="save.isLoading.value" :disabled="!dirty" class="fd:max-sm:h-11 fd:max-sm:w-full">{{ __('Save changes') }}</Button>
			</template>
		</Card>

		<Card v-if="!self" :title="__('Roles')">
			<Skeleton v-if="roles.isPending.value" :lines="4" />
			<div v-else class="fd:flex fd:flex-col fd:gap-3" role="group" :aria-label="__('Roles')">
				<Checkbox
					v-for="role in roles.data.value ?? []"
					:key="role.slug"
					:model-value="form.roles.includes(role.slug)"
					:label="role.name"
					@update:model-value="(checked: boolean) => toggleRole(role.slug, checked)"
				/>
			</div>
		</Card>
	</div>
</template>
