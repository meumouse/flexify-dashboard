<script setup lang="ts">
import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { computed, reactive, ref } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useFragments } from '@/composables/useFragments';
import { useToasts } from '@/composables/useToasts';
import { useApi } from '@/core/api';
import { bootJson } from '@/core/boot';
import { errorMessage } from '@/core/errors';
import { __, _n, sprintf } from '@/core/i18n';
import { dateTimeText } from '@/core/tasks';
import { SCREEN_SCRIPT_ID, parseScreen } from '@/shared/wp/screen';
import PageShell from '@/shell/PageShell.vue';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import EmptyState from '@/ui/EmptyState.vue';
import ExtensionFragment from '@/ui/ExtensionFragment.vue';
import FormField from '@/ui/FormField.vue';
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Spinner from '@/ui/Spinner.vue';
import Switch from '@/ui/Switch.vue';
import { pendingCount, updateTasks, type UpdateTask, type UpdatesAnswer } from './updates';

/**
 * Dashboard → Updates: what has a newer version — WordPress itself, plugins, themes, translations —
 * and updating it. Plugins, themes and translations are picked and run one after the other, each
 * showing how it went; WordPress is updated on its own, after a confirmation.
 */

const KEY = ['updates'];

const { panel } = useApi();
const toasts = useToasts();
const confirm = useConfirm();
const cache = useQueryCache();
const classicUrl = parseScreen(bootJson<unknown>(SCREEN_SCRIPT_ID, null)).classicUrl;

// What plugins print above the updates on the classic screen (`core_upgrade_preamble`).
const fragments = useFragments({ region: 'updates' });

const updates = useQuery({ key: KEY, query: ({ signal }) => panel.request<UpdatesAnswer>('GET', 'updates', undefined, { signal }) });
const data = computed(() => updates.data.value);

const check = useMutation({
	mutation: () => panel.request<UpdatesAnswer>('POST', 'updates/check'),
	onSuccess: (answer) => {
		cache.setQueryData(KEY, answer);
		toasts.success(__('Checked for updates'));
	},
	onError: (error) => toasts.error(errorMessage(error)),
});

const tasks = computed<UpdateTask[]>(() => (data.value ? updateTasks(data.value, __('It has to be updated where it was bought, or with its licence active.')) : []));
const runnable = computed(() => tasks.value.filter((task) => !task.blocked));

/** What is picked to run; everything runnable until the user unpicks. */
const unpicked = ref<string[]>([]);
const picked = computed(() => runnable.value.filter((task) => !unpicked.value.includes(task.id)));

function toggle(id: string, on: boolean): void {
	unpicked.value = on ? unpicked.value.filter((entry) => entry !== id) : [...unpicked.value, id];
}

/** How each task of the current run went: `running`, `done`, or the reason it failed. */
const progress = reactive<Record<string, string>>({});
const running = ref(false);

const label = (task: UpdateTask) => (task.kind === 'translations' ? sprintf(_n('%d translation', '%d translations', data.value?.translations ?? 0), data.value?.translations ?? 0) : task.name);
const kindLabel = (task: UpdateTask) => ({ plugin: __('Plugin'), theme: __('Theme'), translations: __('Translations') })[task.kind];

async function runPicked(): Promise<void> {
	const queue = [...picked.value];

	running.value = true;
	Object.keys(progress).forEach((key) => delete progress[key]);

	let failed = 0;

	// One at a time: each one replaces files on the site, and two at once step on each other.
	for (const task of queue) {
		progress[task.id] = 'running';

		try {
			await panel.request('POST', task.path);
			progress[task.id] = 'done';
		} catch (error) {
			progress[task.id] = errorMessage(error);
			failed += 1;
		}
	}

	running.value = false;

	if (failed) {
		toasts.error(sprintf(_n('%d update failed.', '%d updates failed.', failed), failed));
	} else {
		toasts.success(sprintf(_n('%d update installed', '%d updates installed', queue.length), queue.length));
	}

	// What failed stays on screen with its reason; what worked leaves the list with the next read.
	await updates.refetch();
}

const updateCore = useMutation({
	mutation: () => panel.request<{ updated: boolean; version: string }>('POST', 'updates/core'),
	onSuccess: (result) => {
		toasts.success(sprintf(__('WordPress updated to %s'), result.version));
		// The page that is open belongs to the old version: start over on the new one.
		window.location.reload();
	},
	onError: (error) => toasts.error(errorMessage(error)),
});

async function askThenUpdateCore(): Promise<void> {
	const core = data.value?.core;

	if (!core?.latest) {
		return;
	}

	const confirmed = await confirm({
		title: sprintf(__('Update WordPress to %s?'), core.latest),
		message: __('The site goes into maintenance mode for a moment while the files are replaced. Make a backup first: a failed update of WordPress itself is not undone from here.'),
		confirmLabel: __('Update WordPress'),
		danger: true,
	});

	if (confirmed) {
		updateCore.mutate();
	}
}

const setAutoMajor = useMutation({
	mutation: (major: boolean) => panel.request<UpdatesAnswer>('POST', 'updates/core/auto', { major }),
	onSuccess: (answer) => {
		cache.setQueryData(KEY, answer);
		toasts.success(__('Automatic updates changed'));
	},
	onError: (error) => toasts.error(errorMessage(error)),
});
</script>

<template>
	<PageShell>
		<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
			<PageHeader
				:title="__('Updates')"
				:description="data ? (pendingCount(data) ? sprintf(_n('%d update is waiting.', '%d updates are waiting.', pendingCount(data)), pendingCount(data)) : __('Everything is up to date.')) : ''"
			>
				<template #actions>
					<Button variant="outline" icon="refresh-cw" class="fd:max-sm:min-h-11" :loading="check.isLoading.value" :disabled="running" @click="check.mutate()">{{ __('Check again') }}</Button>
				</template>
			</PageHeader>

			<Notice v-if="updates.error.value" tone="error">{{ errorMessage(updates.error.value) }}</Notice>

			<div v-else-if="!data" class="fd:flex fd:flex-col fd:gap-4">
				<Skeleton height="8rem" rounded="card" />
				<Skeleton height="12rem" rounded="card" />
			</div>

			<template v-else>
				<Card v-if="fragments.slot('preamble')" :title="__('From plugins')" data-testid="updates-plugins">
					<ExtensionFragment name="preamble" :html="fragments.slot('preamble')" />
				</Card>

				<Notice v-if="!data.direct" tone="warning" :title="__('This site asks for FTP credentials')" data-testid="updates-ftp">
					{{ __('WordPress cannot write its own files here without them, so updates are run on the classic screen, which asks for them.') }}
					<Link :href="classicUrl">{{ __('Open the classic screen') }}</Link>
				</Notice>

				<Card v-if="data.core" :title="__('WordPress')" data-testid="updates-core">
					<div class="fd:flex fd:flex-col fd:gap-4">
						<div class="fd:flex fd:flex-wrap fd:items-center fd:justify-between fd:gap-x-4 fd:gap-y-3">
							<div class="fd:min-w-0 fd:flex-1 fd:basis-64">
								<p class="fd:flex fd:flex-wrap fd:items-center fd:gap-2 fd:text-theme-sm fd:font-medium fd:text-ui-text">
									{{ sprintf(__('Version %s'), data.core.current) }}
									<Badge v-if="data.core.latest" tone="warning">{{ sprintf(__('%s is available'), data.core.latest) }}</Badge>
									<Badge v-else tone="success">{{ __('Latest version') }}</Badge>
								</p>
								<p v-if="data.last_checked" class="fd:text-theme-xs fd:text-ui-muted">{{ sprintf(__('Last checked %s'), dateTimeText(data.last_checked)) }}</p>
							</div>
							<Button v-if="data.core.latest && data.direct" icon="refresh-cw" class="fd:w-full fd:sm:w-auto fd:max-sm:min-h-11" :loading="updateCore.isLoading.value" :disabled="running" @click="askThenUpdateCore">
								{{ sprintf(__('Update to %s'), data.core.latest) }}
							</Button>
						</div>

						<FormField
							:label="__('Install new major versions automatically')"
							:hint="data.core.auto_fixed ? __('Decided by a constant in wp-config.php, so it cannot be changed here.') : __('Off, WordPress still installs maintenance and security releases by itself.')"
							inline
						>
							<Switch :model-value="data.core.auto_major" :disabled="data.core.auto_fixed || setAutoMajor.isLoading.value" @update:model-value="(major: boolean) => setAutoMajor.mutate(major)" />
						</FormField>
					</div>
				</Card>

				<Card v-if="!tasks.length">
					<EmptyState icon="check-circle" :title="__('Plugins, themes and translations are up to date')" :description="__('WordPress checks twice a day; “Check again” asks now.')" />
				</Card>

				<Card v-else flush :title="__('Plugins, themes and translations')" data-testid="updates-tasks">
					<ul class="fd:flex fd:flex-col fd:divide-y fd:divide-ui-border">
						<li v-for="task in tasks" :key="task.id" :data-task="task.id" class="fd:flex fd:flex-wrap fd:items-center fd:gap-x-4 fd:gap-y-2 fd:p-4 fd:md:px-5">
							<Checkbox v-if="!task.blocked && data.direct" :model-value="!unpicked.includes(task.id)" :disabled="running" class="fd:max-sm:min-h-11 fd:max-sm:items-center" @update:model-value="(on: boolean) => toggle(task.id, on)">
								<span class="fd:sr-only">{{ sprintf(__('Update %s'), label(task)) }}</span>
							</Checkbox>
							<div class="fd:min-w-0 fd:flex-1 fd:basis-56">
								<p class="fd:flex fd:flex-wrap fd:items-center fd:gap-2 fd:text-theme-sm fd:font-medium fd:text-ui-text">
									{{ label(task) }}
									<Badge tone="neutral">{{ kindLabel(task) }}</Badge>
								</p>
								<p v-if="task.versions" class="fd:text-theme-xs fd:text-ui-muted">{{ task.versions }}</p>
								<p v-if="task.blocked" class="fd:text-theme-xs fd:text-ui-muted">{{ task.blocked }}</p>
								<p v-else-if="progress[task.id] && !['running', 'done'].includes(progress[task.id]!)" class="fd:text-theme-xs fd:text-ui-danger" role="alert">{{ progress[task.id] }}</p>
							</div>
							<Spinner v-if="progress[task.id] === 'running'" :size="18" :label="sprintf(__('Updating %s'), label(task))" />
							<Badge v-else-if="progress[task.id] === 'done'" tone="success">{{ __('Updated') }}</Badge>
							<Badge v-else-if="progress[task.id]" tone="danger">{{ __('Failed') }}</Badge>
						</li>
					</ul>

					<template v-if="data.direct && runnable.length" #footer>
						<Button icon="refresh-cw" class="fd:w-full fd:sm:w-auto fd:max-sm:min-h-11" :loading="running" :disabled="!picked.length" @click="runPicked">
							{{ sprintf(_n('Update %d selected', 'Update %d selected', picked.length), picked.length) }}
						</Button>
					</template>
				</Card>
			</template>
		</div>
	</PageShell>
</template>
