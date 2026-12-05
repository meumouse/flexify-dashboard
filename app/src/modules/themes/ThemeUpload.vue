<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import FileUpload from '@/ui/FileUpload.vue';
import Modal from '@/ui/Modal.vue';
import Notice from '@/ui/Notice.vue';
import Progress from '@/ui/Progress.vue';
import { useThemeActions } from './api';

/**
 * "Upload theme": the ZIP is picked first and installed on request, so a wrong file can be swapped
 * before anything reaches the site. Only the X closes the dialog, so a stray click beside it does
 * not hide an install that is still running.
 */
const open = defineModel<boolean>('open', { default: false });

const { upload } = useThemeActions();

const file = ref<File | null>(null);
const sent = ref(0);
const error = ref('');
const busy = computed(() => upload.isLoading.value);

watch(open, (value) => {
	if (value && !busy.value) {
		file.value = null;
		sent.value = 0;
		error.value = '';
	}
});

async function install(): Promise<void> {
	if (!file.value || busy.value) {
		return;
	}

	error.value = '';
	sent.value = 0;

	try {
		await upload.mutateAsync({ file: file.value, onProgress: (share) => (sent.value = share) });
		open.value = false;
	} catch (reason) {
		error.value = errorMessage(reason);
	}
}
</script>

<template>
	<Modal v-model:open="open" :title="__('Upload theme')" size="lg" persistent closable blur>
		<div class="fd:flex fd:flex-col fd:gap-4">
			<p class="fd:text-theme-sm fd:text-ui-muted">{{ __('A theme in a .zip file can be installed here. It stays inactive until you activate it.') }}</p>

			<FileUpload accept=".zip,application/zip" :disabled="busy" :hint="__('A .zip file')" class="fd:min-h-48" @select="(picked: File) => ((file = picked), (error = ''))" />

			<p v-if="file" class="fd:break-all fd:text-theme-sm fd:text-ui-text" data-testid="theme-file">{{ file.name }}</p>
			<Progress v-if="busy" :value="Math.round(sent * 100)" :label="sent >= 1 ? __('Installing…') : sprintf(__('Uploading… %s'), `${Math.round(sent * 100)}%`)" />
			<Notice v-if="error" tone="error">{{ error }}</Notice>
		</div>

		<template #footer>
			<Button variant="outline" :disabled="busy" @click="open = false">{{ __('Cancel') }}</Button>
			<Button icon="plus" :loading="busy" :disabled="!file" @click="install">{{ __('Install') }}</Button>
		</template>
	</Modal>
</template>
