<script setup lang="ts">
import { computed, reactive, watch } from 'vue';
import { __ } from '@/core/i18n';
import AcfSections from '@/modules/acf/AcfSections.vue';
import { useAcfSection } from '@/modules/acf/useAcfSection';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Modal from '@/ui/Modal.vue';
import PasswordInput from '@/ui/PasswordInput.vue';
import Select from '@/ui/Select.vue';
import Textarea from '@/ui/Textarea.vue';
import { useUserMutations, type Role, type User } from './api';
import { generatePassword } from './users';

/** Adding a person: the three things WordPress needs, and the few it is polite to ask. */

const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{ roles: Role[] }>();

const emit = defineEmits<{ created: [user: User] }>();

const { create } = useUserMutations();
// The fields Advanced Custom Fields adds to a new user; asked while the dialog is open.
const acf = useAcfSection(() => (open.value ? { object: 'user', id: 0 } : null));

watch(open, (isOpen) => isOpen && acf.reset());

const empty = () => ({ username: '', email: '', password: '', name: '', url: '', description: '', role: 'subscriber' });
const form = reactive(empty());

const complete = computed(() => Boolean(form.username && form.email && form.password));
const roleOptions = computed(() => props.roles.map((role) => ({ value: role.slug, label: role.name })));

async function submit(): Promise<void> {
	// A custom field that is not valid stops here, before the user exists without it.
	if (!(await acf.validate())) {
		return;
	}

	const user = await create
		.mutateAsync({
			username: form.username,
			email: form.email,
			password: form.password,
			name: form.name || form.username,
			url: form.url,
			description: form.description,
			roles: [form.role],
		})
		.catch(() => null);

	if (user) {
		// The user exists by now: a field refused at this point is fixed on their profile.
		await acf.save(user.id);
		Object.assign(form, empty());
		open.value = false;
		emit('created', user);
	}
}
</script>

<template>
	<Modal v-model:open="open" :title="__('Add a user')">
		<form id="fd-create-user" class="fd:flex fd:flex-col fd:gap-4" @submit.prevent="complete && submit()">
			<FormField :label="__('Username')" required>
				<Input v-model="form.username" autocomplete="off" :spellcheck="false" autocapitalize="none" autofocus />
			</FormField>
			<FormField :label="__('Email')" required>
				<Input v-model="form.email" type="email" autocomplete="off" />
			</FormField>
			<FormField :label="__('Password')" required :hint="__('The user can change it after signing in.')">
				<div class="fd:flex fd:items-start fd:gap-2">
					<PasswordInput v-model="form.password" autocomplete="new-password" class="fd:min-w-0 fd:flex-1" />
					<Button variant="outline" icon="refresh-cw" @click="form.password = generatePassword()">{{ __('Generate') }}</Button>
				</div>
			</FormField>
			<FormField :label="__('Display name')">
				<Input v-model="form.name" />
			</FormField>
			<FormField :label="__('Role')">
				<Select v-model="form.role" :options="roleOptions" />
			</FormField>
			<FormField :label="__('Website')">
				<Input v-model="form.url" type="url" />
			</FormField>
			<FormField :label="__('Biography')">
				<Textarea v-model="form.description" :rows="3" />
			</FormField>

			<AcfSections v-model="acf.draft.value" :groups="acf.groups.value" :errors="acf.errors.value" :undrawn="acf.undrawn.value" />
		</form>

		<template #footer>
			<Button variant="outline" @click="open = false">{{ __('Cancel') }}</Button>
			<Button type="submit" form="fd-create-user" :loading="create.isLoading.value || acf.busy.value" :disabled="!complete">{{ __('Add user') }}</Button>
		</template>
	</Modal>
</template>
