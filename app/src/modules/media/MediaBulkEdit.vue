<script setup lang="ts">
import { computed, reactive } from 'vue';
import { useApi } from '@/core/api';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Modal from '@/ui/Modal.vue';
import Textarea from '@/ui/Textarea.vue';
import { filledFields, type MediaDraft } from './media';
import { useMediaMutations } from './queries';

/**
 * The same title, alt text, caption or description on several files at once. A field left empty is
 * left alone, so this never clears what it was not told about.
 */
const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{ ids: number[] }>();

const emit = defineEmits<{ done: [] }>();

const { wp } = useApi();
const { bulk } = useMediaMutations();
const form = reactive<MediaDraft>({ title: '', alt_text: '', caption: '', description: '' });
const filled = computed(() => filledFields(form));

async function save(): Promise<void> {
	const data = filled.value;

	await bulk.mutateAsync({ ids: props.ids, action: (id) => wp.request('POST', `media/${id}`, data), message: __('Files updated') });
	Object.assign(form, { title: '', alt_text: '', caption: '', description: '' });
	open.value = false;
	emit('done');
}
</script>

<template>
	<Modal v-model:open="open" :title="__('Edit files')" :description="sprintf(__('%d file(s) will be changed. Fields left empty stay as they are.'), ids.length)">
		<div class="fd:flex fd:flex-col fd:gap-4">
			<FormField :label="__('Title')"><Input v-model="form.title" /></FormField>
			<FormField :label="__('Alternative text')" :hint="__('What the file shows, for people who cannot see it.')"><Input v-model="form.alt_text" /></FormField>
			<FormField :label="__('Caption')"><Input v-model="form.caption" /></FormField>
			<FormField :label="__('Description')"><Textarea v-model="form.description" :rows="3" /></FormField>
		</div>

		<template #footer>
			<Button variant="outline" class="fd:max-sm:min-h-11" @click="open = false">{{ __('Cancel') }}</Button>
			<Button icon="save" class="fd:max-sm:min-h-11" :loading="bulk.isLoading.value" :disabled="!Object.keys(filled).length" @click="save">{{ __('Save changes') }}</Button>
		</template>
	</Modal>
</template>
