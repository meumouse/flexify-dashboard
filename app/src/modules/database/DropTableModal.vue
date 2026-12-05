<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Modal from '@/ui/Modal.vue';
import Notice from '@/ui/Notice.vue';
import PasswordInput from '@/ui/PasswordInput.vue';
import { useDropTable } from './api';

/**
 * Dropping a table: the name typed again and the password asked again, because nothing about it can be
 * undone. The modal only closes from its own buttons while the request runs.
 */

const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{ table: string }>();

const emit = defineEmits<{ dropped: [] }>();

const drop = useDropTable();
const confirmation = ref('');
const password = ref('');

watch(open, () => {
	confirmation.value = '';
	password.value = '';
});

const ready = computed(() => password.value.length > 0 && confirmation.value === props.table);

async function submit(): Promise<void> {
	const done = await drop
		.mutateAsync({ table: props.table, password: password.value })
		.then(() => true)
		.catch(() => false);

	if (done) {
		open.value = false;
		emit('dropped');
	}
}
</script>

<template>
	<Modal v-model:open="open" :title="__('Delete this table?')" :persistent="drop.isLoading.value">
		<form id="fd-drop-table" class="fd:flex fd:flex-col fd:gap-4" @submit.prevent="ready && submit()">
			<Notice tone="error" :title="sprintf(__('%s and everything in it will be gone.'), table)">
				{{ __('A table cannot be brought back. Make sure you have a backup.') }}
			</Notice>
			<FormField :label="sprintf(__('Type %s to confirm'), table)">
				<Input v-model="confirmation" autocomplete="off" :spellcheck="false" autocapitalize="none" />
			</FormField>
			<FormField :label="__('Your password')" :hint="__('Asked again because this cannot be undone.')">
				<PasswordInput v-model="password" autocomplete="current-password" />
			</FormField>
		</form>

		<template #footer>
			<Button variant="outline" autofocus :disabled="drop.isLoading.value" @click="open = false">{{ __('Cancel') }}</Button>
			<Button type="submit" form="fd-drop-table" variant="danger" :loading="drop.isLoading.value" :disabled="!ready">{{ __('Delete the table') }}</Button>
		</template>
	</Modal>
</template>
