<script setup lang="ts">
import { computed, ref } from 'vue';
import { useApi } from '@/core/api';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import Modal from '@/ui/Modal.vue';
import Select from '@/ui/Select.vue';
import Switch from '@/ui/Switch.vue';
import Textarea from '@/ui/Textarea.vue';
import { useUserMutations, type Role } from './api';

/** Changing a few things about several people at once. Fields left alone stay as they are. */

const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{ ids: number[]; roles: Role[] }>();

const emit = defineEmits<{ done: [] }>();

const { wp } = useApi();
const { bulk } = useUserMutations();
const role = ref('');
const replaceBio = ref(false);
const description = ref('');

const changes = computed<Record<string, unknown>>(() => ({
	...(role.value ? { roles: [role.value] } : {}),
	...(replaceBio.value ? { description: description.value } : {}),
}));

const roleOptions = computed(() => props.roles.map((item) => ({ value: item.slug, label: item.name })));

async function save(): Promise<void> {
	const data = changes.value;
	const done = await bulk
		.mutateAsync({ ids: props.ids, action: (id) => wp.request('POST', `users/${id}`, data), message: __('Users updated') })
		.then(() => true)
		.catch(() => false);

	if (done) {
		role.value = '';
		description.value = '';
		replaceBio.value = false;
		open.value = false;
		emit('done');
	}
}
</script>

<template>
	<Modal v-model:open="open" :title="__('Edit users')" :description="sprintf(__('%d user(s) will be changed. Fields left empty stay as they are.'), ids.length)">
		<div class="fd:flex fd:flex-col fd:gap-4">
			<FormField :label="__('Role')">
				<Select v-model="role" :options="roleOptions" :placeholder="__('Leave unchanged')" />
			</FormField>
			<FormField :label="__('Replace the biography')" inline>
				<Switch v-model="replaceBio" />
			</FormField>
			<FormField v-if="replaceBio" :label="__('Biography')">
				<Textarea v-model="description" :rows="3" />
			</FormField>
		</div>

		<template #footer>
			<Button variant="outline" @click="open = false">{{ __('Cancel') }}</Button>
			<Button :loading="bulk.isLoading.value" :disabled="!Object.keys(changes).length" @click="save">{{ __('Save changes') }}</Button>
		</template>
	</Modal>
</template>
