<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { formatBytes } from '@/modules/media/media';
import Button from '@/ui/Button.vue';
import FileUpload from '@/ui/FileUpload.vue';
import IconButton from '@/ui/IconButton.vue';
import Modal from '@/ui/Modal.vue';
import UploadRow from '@/ui/UploadRow.vue';
import { usePluginActions, useUploadPlugin } from './api';
import type { UploadedPlugin } from './plugins';

/**
 * "Upload plugin": the ZIP is picked first and installed on request, so a wrong file can be swapped
 * before anything reaches the site. The row of the file follows the request: the share sent while
 * it uploads, then "Installing" while the server unpacks it, then the outcome. Only the X closes the
 * dialog, so a stray click beside it does not hide an install that is still running.
 */
const open = defineModel<boolean>('open', { default: false });

type Phase = 'ready' | 'uploading' | 'installing' | 'done' | 'failed';

const upload = useUploadPlugin();
const { activate } = usePluginActions();

const file = ref<File | null>(null);
const phase = ref<Phase>('ready');
const sent = ref(0);
const error = ref('');
const result = ref<UploadedPlugin | null>(null);

const busy = computed(() => phase.value === 'uploading' || phase.value === 'installing');
const installed = computed(() => result.value?.plugin ?? null);

const status = computed(() => {
	switch (phase.value) {
		case 'uploading':
			return sprintf(__('Uploading… %s'), `${Math.round(sent.value * 100)}%`);
		case 'installing':
			return __('Installing…');
		case 'done':
			return result.value?.message || __('Plugin installed');
		case 'failed':
			return error.value;
		default:
			return __('Ready to install');
	}
});

function reset(): void {
	file.value = null;
	phase.value = 'ready';
	sent.value = 0;
	error.value = '';
	result.value = null;
}

// A dialog opened again starts over, unless an install it left running is still going.
watch(open, (value) => {
	if (value && !busy.value) {
		reset();
	}
});

function choose(picked: File): void {
	reset();
	file.value = picked;
}

async function activateInstalled(): Promise<void> {
	if (!installed.value) {
		return;
	}

	try {
		await activate.mutateAsync(installed.value.slug);
		open.value = false;
	} catch {
		// The action already said what went wrong; the dialog stays.
	}
}

async function install(): Promise<void> {
	if (!file.value || busy.value) {
		return;
	}

	phase.value = 'uploading';
	sent.value = 0;
	error.value = '';

	try {
		result.value = await upload.mutateAsync({
			file: file.value,
			onProgress: (share) => {
				sent.value = share;

				// Every byte is there: what is left is the server unpacking and installing it.
				if (share >= 1) {
					phase.value = 'installing';
				}
			},
		});
		phase.value = 'done';
	} catch (reason) {
		error.value = errorMessage(reason);
		phase.value = 'failed';
	}
}
</script>

<template>
	<Modal v-model:open="open" :title="__('Upload plugin')" size="lg" persistent closable blur>
		<div class="fd:flex fd:flex-col fd:gap-4">
			<p class="fd:text-theme-sm fd:text-ui-muted">{{ __('A plugin in a .zip file can be installed here. It stays inactive until you turn it on.') }}</p>

			<FileUpload accept=".zip,application/zip" :disabled="busy" :hint="__('A .zip file')" class="fd:min-h-48" @select="choose" />

			<UploadRow v-if="file" :name="file.name" :detail="formatBytes(file.size)" icon="package" :phase="phase === 'installing' ? 'processing' : phase" :sent="sent" :status="status">
				<template #actions>
					<IconButton v-if="phase === 'ready' || phase === 'failed'" icon="x" size="sm" :label="sprintf(__('Remove %s'), file.name)" @click="reset" />
					<IconButton v-if="phase === 'failed'" icon="refresh-cw" size="sm" :label="__('Try again')" @click="install" />
				</template>
			</UploadRow>
		</div>

		<template #footer>
			<template v-if="phase === 'done'">
				<Button variant="outline" @click="reset">{{ __('Upload another') }}</Button>
				<Button
					v-if="installed && !installed.active"
					:loading="activate.isLoading.value"
					@click="activateInstalled"
				>
					{{ __('Activate') }}
				</Button>
			</template>
			<Button v-else icon="arrow-out-up-square-half" :disabled="!file || phase === 'failed'" :loading="busy" @click="install">{{ __('Install') }}</Button>
		</template>
	</Modal>
</template>
