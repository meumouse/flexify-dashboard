<script setup lang="ts">
import { ref, watch } from 'vue';
import { __, sprintf } from '@/core/i18n';
import { useSessionStore } from '@/stores/session';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import Modal from '@/ui/Modal.vue';
import RadioGroup from '@/ui/RadioGroup.vue';
import UserSelect from './UserSelect.vue';
import { useUserMutations } from './api';

/**
 * Deleting people asks what happens to what they wrote.
 *
 * WordPress will not delete a user without being told, and the old Vue screen answered for it —
 * everything always went to user 1, whoever that happens to be on the site. Here the person
 * deleting chooses, and the default heir is themselves.
 */

const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{ ids: number[] }>();

const emit = defineEmits<{ done: [] }>();

const session = useSessionStore();
const { bulk, remove } = useUserMutations();
const mode = ref<'reassign' | 'delete'>('reassign');
const heir = ref<number | null>(session.user.id);

// Each time it opens, it starts from the safe answer.
watch(open, (value) => {
	if (value) {
		mode.value = 'reassign';
		heir.value = session.user.id;
	}
});

const options = [
	{ value: 'reassign', label: __('Give their content to someone else') },
	{ value: 'delete', label: __('Delete their content too'), description: __('Posts, pages and uploads they own go with them.') },
];

async function confirm(): Promise<void> {
	const done = await bulk
		.mutateAsync({ ids: props.ids, action: remove(mode.value === 'reassign' ? (heir.value ?? session.user.id) : null), message: __('Users deleted') })
		.then(() => true)
		.catch(() => false);

	if (done) {
		open.value = false;
		emit('done');
	}
}
</script>

<template>
	<Modal v-model:open="open" :title="__('Delete these users?')" :description="sprintf(__('%d user(s) will be deleted. This cannot be undone.'), ids.length)">
		<div class="fd:flex fd:flex-col fd:gap-4">
			<FormField :label="__('Their content')" group>
				<RadioGroup :model-value="mode" :options="options" @update:model-value="(value: string) => (mode = value as 'reassign' | 'delete')" />
			</FormField>
			<FormField v-if="mode === 'reassign'" :label="__('New owner')">
				<UserSelect v-model="heir" :placeholder="__('Choose a user')" />
			</FormField>
		</div>

		<template #footer>
			<Button variant="outline" autofocus @click="open = false">{{ __('Cancel') }}</Button>
			<Button variant="danger" :loading="bulk.isLoading.value" :disabled="mode === 'reassign' && !heir" @click="confirm">{{ __('Delete') }}</Button>
		</template>
	</Modal>
</template>
