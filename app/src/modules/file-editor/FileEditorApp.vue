<script setup lang="ts">
import { useMutation, useQuery } from '@pinia/colada';
import { computed, ref, watch } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { useUnsavedChanges } from '@/composables/useUnsavedChanges';
import { useApi } from '@/core/api';
import { query } from '@/core/api/client';
import { bootJson } from '@/core/boot';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import PageShell from '@/shell/PageShell.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import CodeEditor from '@/ui/CodeEditor.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';

/**
 * The file editor of themes and plugins: pick one, pick a file, change it, save.
 *
 * Saving goes through WordPress's own check: a PHP file is tried on the site first, and put back as
 * it was when the change breaks it. What the check says is shown as it came, with the line.
 */

/** What `FileEditorPage::get_boot_json()` prints. */
interface EditorScreen {
	type: 'theme' | 'plugin';
	targets: { value: string; label: string }[];
	target: string;
	file: string;
	/** Themes or plugins in use: a mistake in them shows on the site at once. */
	live: string[];
}

interface FileAnswer {
	files: string[];
	file?: string;
	content?: string;
	writable?: boolean;
}

const screen = bootJson<EditorScreen>('fd-file-editor-page-data', { type: 'theme', targets: [], target: '', file: '', live: [] });
const { panel } = useApi();
const toasts = useToasts();
const confirm = useConfirm();

const target = ref(screen.target);
const file = ref(screen.file);
const content = ref('');
const original = ref('');
const failure = ref('');

const list = useQuery({
	key: () => ['files', screen.type, target.value],
	enabled: () => target.value !== '',
	query: () => panel.request<FileAnswer>('GET', `files/${screen.type}${query({ target: target.value })}`),
});

const files = computed(() => list.data.value?.files ?? []);

// The file the address asked for, or the one a person would look for first.
watch(
	files,
	(names) => {
		// Before the list arrives there is nothing to compare with: the file the address asked for stays.
		if (names.length && !names.includes(file.value)) {
			// A plugin opens on its main file, a theme on its stylesheet: where the native editors open.
			file.value = (screen.type === 'plugin' && names.includes(target.value) ? target.value : names.find((name) => name.endsWith('style.css'))) ?? names.find((name) => name.endsWith('.php')) ?? names[0] ?? '';
		}
	},
	{ immediate: true },
);

// The address names what is open, with the arguments of the native editors (`theme` or `plugin`, and
// `file`): a reload or a copied link comes back to the same file. Replaced, not pushed: moving between
// files is not a trail the back button should walk.
watch([target, file], ([currentTarget, currentFile]) => {
	if (currentTarget === '' || currentFile === '') {
		return;
	}

	const params = new URLSearchParams(window.location.search);

	params.set(screen.type, currentTarget);
	params.set('file', currentFile);

	window.history.replaceState(window.history.state, '', `${window.location.pathname}?${params.toString()}${window.location.hash}`);
});

const opened = useQuery({
	key: () => ['files', screen.type, target.value, file.value],
	enabled: () => target.value !== '' && file.value !== '' && files.value.includes(file.value),
	query: () => panel.request<FileAnswer>('GET', `files/${screen.type}${query({ target: target.value, file: file.value })}`),
});

watch(
	() => opened.data.value,
	(answer) => {
		if (answer?.file === file.value) {
			original.value = answer.content ?? '';
			content.value = original.value;
			failure.value = '';
		}
	},
	{ immediate: true },
);

const dirty = computed(() => content.value !== original.value);
const live = computed(() => screen.live.includes(target.value));
const writable = computed(() => opened.data.value?.writable !== false);

useUnsavedChanges(dirty, { confirmRouteLeave: false });

/** Leaving the file on screen with changes in it asks first. */
async function leave(change: () => void): Promise<void> {
	if (dirty.value && !(await confirm({ title: __('Leave this file?'), message: __('The changes made to it and not saved yet will be lost.'), confirmLabel: __('Leave') }))) {
		return;
	}

	change();
}

const save = useMutation({
	mutation: () => panel.request('POST', `files/${screen.type}`, { target: target.value, file: file.value, content: content.value }),
	onSuccess: () => {
		original.value = content.value;
		failure.value = '';
		toasts.success(__('File saved'));
	},
	// Kept on screen, next to the editor: it names the line that broke.
	onError: (error) => (failure.value = errorMessage(error)),
});

// Each file gets an editor of its own (the `key` below): the undo history of one must not reach into the next.
const fileOptions = computed(() => files.value.map((name) => ({ value: name, label: name })));
const title = screen.type === 'theme' ? __('Theme file editor') : __('Plugin file editor');
</script>

<template>
	<PageShell width="full">
		<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
			<PageHeader :title="title" :description="__('Change the code of what is installed. For someone who knows what the file does.')" />

			<Notice tone="warning" :title="__('This edits the files the site runs on')" data-testid="editor-warning">
				{{ __('A mistake can take the site down, and an update of the theme or plugin overwrites what is changed here. Prefer a child theme or a plugin of your own.') }}
			</Notice>

			<Card v-if="!screen.targets.length">
				<EmptyState icon="file" :title="__('Nothing to edit')" />
			</Card>

			<template v-else>
				<Card>
					<div class="fd:grid fd:gap-4 fd:sm:grid-cols-2">
						<FormField :label="screen.type === 'theme' ? __('Theme') : __('Plugin')">
							<Select :model-value="target" :options="screen.targets" @update:model-value="(value: string) => leave(() => ((target = value), (file = '')))" />
						</FormField>
						<FormField :label="__('File')">
							<Select :model-value="file" :options="fileOptions" :disabled="list.isPending.value" @update:model-value="(value: string) => leave(() => (file = value))" />
						</FormField>
					</div>
				</Card>

				<Notice v-if="list.error.value || opened.error.value" tone="error">{{ errorMessage(list.error.value ?? opened.error.value) }}</Notice>

				<Card v-else :title="file || __('File')" data-testid="editor">
					<div class="fd:flex fd:flex-col fd:gap-4">
						<Notice v-if="live" tone="info">{{ screen.type === 'theme' ? __('This theme is in use: what you save shows on the site at once.') : __('This plugin is active: what you save runs on the site at once.') }}</Notice>
						<Notice v-if="!writable" tone="warning">{{ __('WordPress cannot write this file. Change its permissions on the server to edit it here.') }}</Notice>
						<Notice v-if="failure" tone="error" :title="__('The file was not saved')" data-testid="editor-failure">{{ failure }}</Notice>

						<Skeleton v-if="opened.isPending.value" height="max(24rem, 60dvh)" />
						<CodeEditor v-else :key="`${target}/${file}`" v-model="content" :filename="file" :aria-label="sprintf(__('Content of %s'), file)" :disabled="!writable" />
					</div>

					<template #footer>
						<Button variant="outline" class="fd:max-sm:min-h-11" :disabled="!dirty || save.isLoading.value" @click="content = original">{{ __('Discard changes') }}</Button>
						<Button icon="save" class="fd:max-sm:min-h-11" :loading="save.isLoading.value" :disabled="!dirty || !writable" @click="save.mutate()">{{ __('Update file') }}</Button>
					</template>
				</Card>
			</template>
		</div>
	</PageShell>
</template>
