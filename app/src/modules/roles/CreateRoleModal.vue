<script setup lang="ts">
import { computed, ref } from 'vue';
import { __ } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Modal from '@/ui/Modal.vue';
import { useRoleMutations } from './api';
import { slugify } from './roles';

/**
 * Adding a role. The slug follows the name until someone edits it: it cannot be changed later, so it
 * is shown before it is created.
 */

const open = defineModel<boolean>('open', { default: false });

const emit = defineEmits<{ created: [slug: string] }>();

const { create } = useRoleMutations();
const nameHint = __('What people see, for example "Shop manager".');
const name = ref('');
const typedSlug = ref<string | null>(null);

const slug = computed({
	get: () => typedSlug.value ?? slugify(name.value),
	set: (value: string) => (typedSlug.value = slugify(value)),
});

async function submit(): Promise<void> {
	const created = slug.value;
	const done = await create
		.mutateAsync({ name: name.value.trim(), slug: created })
		.then(() => true)
		.catch(() => false);

	if (done) {
		name.value = '';
		typedSlug.value = null;
		open.value = false;
		emit('created', created);
	}
}
</script>

<template>
	<Modal v-model:open="open" :title="__('Add a role')">
		<form id="fd-create-role" class="fd:flex fd:flex-col fd:gap-4" @submit.prevent="name.trim() && slug && submit()">
			<FormField :label="__('Name')" :hint="nameHint" required>
				<Input v-model="name" autofocus />
			</FormField>
			<FormField :label="__('Slug')" :hint="__('How WordPress stores it. It cannot be changed later.')" required>
				<Input v-model="slug" :spellcheck="false" autocapitalize="none" />
			</FormField>
		</form>

		<template #footer>
			<Button variant="outline" @click="open = false">{{ __('Cancel') }}</Button>
			<Button type="submit" form="fd-create-role" :loading="create.isLoading.value" :disabled="!name.trim() || !slug">{{ __('Add role') }}</Button>
		</template>
	</Modal>
</template>
