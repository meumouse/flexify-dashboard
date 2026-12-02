<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { formatBytes } from '@/modules/media/media';
import Button from '@/ui/Button.vue';
import FileUpload from '@/ui/FileUpload.vue';
import IconButton from '@/ui/IconButton.vue';
import Icon from '@/ui/icons/Icon.vue';
import Modal from '@/ui/Modal.vue';
import Progress from '@/ui/Progress.vue';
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
		<div class="flex flex-col gap-4">
			<p class="text-theme-sm text-ui-muted">{{ __('A plugin in a .zip file can be installed here. It stays inactive until you turn it on.') }}</p>

			<FileUpload accept=".zip,application/zip" :disabled="busy" :hint="__('A .zip file')" class="min-h-48" @select="choose" />

			<div v-if="file" class="flex flex-col gap-3 rounded-xl border border-ui-border p-4" data-fd-upload-row :data-fd-phase="phase">
				<div class="flex items-start gap-3">
					<span class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-ui-surface-muted text-ui-muted" aria-hidden="true">
						<Icon icon="package" :size="20" />
					</span>
					<div class="min-w-0 flex-1">
						<p class="truncate text-theme-sm font-medium text-ui-text">{{ file.name }}</p>
						<p class="text-theme-xs text-ui-muted">{{ formatBytes(file.size) }}</p>
					</div>
					<IconButton v-if="phase === 'ready' || phase === 'failed'" icon="x" size="sm" :label="sprintf(__('Remove %s'), file.name)" @click="reset" />
					<IconButton v-if="phase === 'failed'" icon="refresh-cw" size="sm" :label="__('Try again')" @click="install" />
				</div>

				<Progress v-if="phase === 'uploading'" :value="sent * 100" :label="__('Upload progress')" />
				<div v-else-if="phase === 'installing'" role="progressbar" :aria-label="__('Installing…')" class="fd-upload-indeterminate h-2 w-full overflow-hidden rounded-full bg-(--fd-ui-progress-track)">
					<span class="block h-full w-1/3 rounded-full bg-ui-primary" />
				</div>
				<Progress v-else-if="phase === 'done'" :value="100" tone="success" :label="__('Upload progress')" />

				<p
					:class="['flex items-center gap-1.5 text-theme-xs', phase === 'done' ? 'text-ui-success' : phase === 'failed' ? 'text-ui-danger' : 'text-ui-muted']"
					role="status"
				>
					<Icon v-if="phase === 'done'" icon="check-circle" :size="14" />
					<Icon v-else-if="phase === 'failed'" icon="alert-circle" :size="14" />
					{{ status }}
				</p>
			</div>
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

<style scoped>
/* "Installing" has no share to show: a stripe runs across the track until the server answers. */
.fd-upload-indeterminate > span {
	animation: fd-upload-indeterminate 1.1s ease-in-out infinite;
}

@keyframes fd-upload-indeterminate {
	from {
		translate: -100% 0;
	}

	to {
		translate: 300% 0;
	}
}

/* Without motion the stripe holds still across the whole track and only its colour says it is busy. */
@media (prefers-reduced-motion: reduce) {
	.fd-upload-indeterminate > span {
		width: 100%;
		animation: none;
		opacity: 0.6;
	}
}
</style>
