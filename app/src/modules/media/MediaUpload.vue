<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { bootJson } from '@/core/boot';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import FileUpload from '@/ui/FileUpload.vue';
import IconButton from '@/ui/IconButton.vue';
import Modal from '@/ui/Modal.vue';
import UploadRow, { type UploadPhase } from '@/ui/UploadRow.vue';
import { NO_UPLOAD_RULES, UPLOAD_RULES_ID, allowedExtensions, formatBytes, iconFor, type MediaTypeKey, type UploadRules } from './media';
import { useMediaMutations } from './queries';

/**
 * "Upload files": the files are picked first and sent on request, so a wrong one can be taken out
 * before anything reaches the library. Each file has a row that follows its request: the share sent
 * while it uploads, then "Processing" while the server stores it and cuts its sizes, then the
 * outcome. Only the X closes the dialog, so a stray click beside it does not hide a queue that is
 * still running.
 *
 * Under the drop zone it says what the server takes: the extensions this user may upload, by kind, and
 * the largest file. The picker offers only those; a file dropped in that is not one of them is refused
 * by the server and says so on its row.
 */
const open = defineModel<boolean>('open', { default: false });

type Row = { id: number; file: File; phase: UploadPhase; sent: number; error: string };

const toasts = useToasts();
const { upload, refresh } = useMediaMutations();

const rules = bootJson<UploadRules>(UPLOAD_RULES_ID, NO_UPLOAD_RULES);
const allowed = allowedExtensions(rules.allowed_types ?? {});
const accept = allowed.flatMap((group) => group.extensions.map((extension) => `.${extension}`)).join(',');
const kindLabels: Record<MediaTypeKey, string> = { image: __('Images'), video: __('Video'), audio: __('Audio'), document: __('Documents'), other: __('Other') };

const rows = ref<Row[]>([]);
const busy = ref(false);
let lastId = 0;

const waiting = computed(() => rows.value.some((row) => row.phase === 'ready'));
/** Nothing left to send or to wait for, and at least one file made it. */
const finished = computed(() => !busy.value && !waiting.value && rows.value.some((row) => row.phase === 'done'));

/** Put a file in the queue. A queue that is already running picks it up when it gets there. */
function add(file: File): void {
	rows.value.push({ id: (lastId += 1), file, phase: 'ready', sent: 0, error: '' });
}

defineExpose({ add });

function remove(row: Row): void {
	rows.value = rows.value.filter((other) => other.id !== row.id);
}

// A dialog opened again drops what already went up; what is waiting, or failed, is still its business.
watch(open, (value) => {
	if (value) {
		rows.value = rows.value.filter((row) => row.phase !== 'done');
	}
});

function statusOf(row: Row): string {
	switch (row.phase) {
		case 'uploading':
			return sprintf(__('Uploading… %s'), `${Math.round(row.sent * 100)}%`);
		case 'processing':
			return __('Processing…');
		case 'done':
			return __('Uploaded');
		case 'failed':
			return row.error;
		default:
			return __('Ready to upload');
	}
}

async function send(row: Row): Promise<boolean> {
	row.phase = 'uploading';
	row.sent = 0;
	row.error = '';

	try {
		await upload.mutateAsync({
			file: row.file,
			onProgress: (share) => {
				row.sent = share;

				// Every byte is there: what is left is the server storing the file and cutting its sizes.
				if (share >= 1) {
					row.phase = 'processing';
				}
			},
		});
		row.phase = 'done';

		return true;
	} catch (reason) {
		row.error = errorMessage(reason);
		row.phase = 'failed';

		return false;
	}
}

/**
 * Sends what is waiting, one file after another: a dozen files at once is a dozen full-size bodies
 * in flight, and the first thing to give way is the upload limit of the host.
 */
async function start(): Promise<void> {
	if (busy.value) {
		return;
	}

	busy.value = true;

	let uploaded = 0;

	// Looked up again on every turn, so a file added while the queue runs is sent too.
	for (let row = rows.value.find((next) => next.phase === 'ready'); row; row = rows.value.find((next) => next.phase === 'ready')) {
		uploaded += (await send(row)) ? 1 : 0;
	}

	busy.value = false;

	if (uploaded) {
		toasts.success(__('Files uploaded'));
		void refresh();
	}
}

function retry(row: Row): void {
	row.phase = 'ready';
	void start();
}
</script>

<template>
	<Modal v-model:open="open" :title="__('Upload files')" size="lg" persistent closable blur>
		<div class="fd:flex fd:flex-col fd:gap-4">
			<p class="fd:text-theme-sm fd:text-ui-muted">{{ __('Files can be added to the media library here. Nothing is sent until you ask for it.') }}</p>

			<FileUpload
				multiple
				class="fd:min-h-48"
				:accept="accept || undefined"
				:max-bytes="rules.max_upload_size"
				:hint="rules.max_upload_size ? sprintf(__('Up to %s per file'), formatBytes(rules.max_upload_size)) : ''"
				@select="add"
				@error="(message: string) => toasts.error(message)"
			>
				{{ __('Choose files or drag them here') }}
			</FileUpload>

			<section v-if="allowed.length" class="fd:rounded-xl fd:bg-ui-surface-muted fd:p-4" data-fd-allowed-files>
				<h2 class="fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ __('Allowed files') }}</h2>
				<dl class="fd:mt-2 fd:flex fd:flex-col fd:gap-1.5 fd:text-theme-xs">
					<div v-for="group in allowed" :key="group.kind" class="fd:flex fd:flex-col fd:gap-x-3 fd:sm:flex-row">
						<dt class="fd:shrink-0 fd:font-medium fd:text-ui-text fd:sm:w-24">{{ kindLabels[group.kind] }}</dt>
						<dd class="fd:text-ui-muted">{{ group.extensions.join(', ') }}</dd>
					</div>
				</dl>
			</section>

			<UploadRow
				v-for="row in rows"
				:key="row.id"
				:name="row.file.name"
				:detail="formatBytes(row.file.size)"
				:icon="iconFor(row.file.type)"
				:phase="row.phase"
				:sent="row.sent"
				:status="statusOf(row)"
			>
				<template #actions>
					<IconButton v-if="row.phase === 'ready' || row.phase === 'failed'" icon="x" size="sm" :label="sprintf(__('Remove %s'), row.file.name)" @click="remove(row)" />
					<IconButton v-if="row.phase === 'failed'" icon="refresh-cw" size="sm" :label="__('Try again')" @click="retry(row)" />
				</template>
			</UploadRow>
		</div>

		<template #footer>
			<template v-if="finished">
				<Button variant="outline" @click="rows = []">{{ __('Upload more') }}</Button>
				<Button @click="open = false">{{ __('Done') }}</Button>
			</template>
			<Button v-else icon="arrow-out-up-square-half" :disabled="!waiting" :loading="busy" @click="start">{{ __('Upload') }}</Button>
		</template>
	</Modal>
</template>
