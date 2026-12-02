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
import { useRoles, useUserMutations, type User } from './api';
import { useUnsavedChanges } from '@/composables/useUnsavedChanges';

/** The profile of a user and their roles, saved together. */

const props = defineProps<{ user: User }>();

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
	save.mutate({ id: props.user.id, data: { ...form } });
}
</script>

<template>
	<div class="grid gap-6 lg:grid-cols-3">
		<Card :title="__('Profile')" class="lg:col-span-2">
			<form id="fd-user-profile" class="grid gap-4 sm:grid-cols-2" @submit.prevent="dirty && submit()">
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
				<FormField :label="__('Biography')" class="sm:col-span-2">
					<Textarea v-model="form.description" :rows="4" />
				</FormField>
			</form>

			<template #footer>
				<Button type="submit" form="fd-user-profile" icon="save" :loading="save.isLoading.value" :disabled="!dirty" class="max-sm:h-11 max-sm:w-full">{{ __('Save changes') }}</Button>
			</template>
		</Card>

		<Card :title="__('Roles')">
			<Skeleton v-if="roles.isPending.value" :lines="4" />
			<div v-else class="flex flex-col gap-3" role="group" :aria-label="__('Roles')">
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
