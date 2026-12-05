<script setup lang="ts">
import { useQuery, useQueryCache } from '@pinia/colada';
import { computed, ref } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { downloadText } from '@/core/download';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Notice from '@/ui/Notice.vue';
import Pagination from '@/ui/Pagination.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import SearchField from '../components/SearchField.vue';
import SidePanel from '../components/SidePanel.vue';
import { PANEL_NAMESPACE, useNamespace } from '@/core/api';
import type { Page } from '@/core/api/client';
import { useWooApi, withQuery } from '../api';
import { formatDate } from '../orders/orderFormat';

/** The store's log files by source, each read page by page and searched, and deleted when no longer needed. */

interface LogFile {
	id: string;
	source: string;
	created: string;
	modified: string | null;
	size: number;
}

const { fd } = useWooApi();
const panel = useNamespace(PANEL_NAMESPACE);
const cache = useQueryCache();
const confirm = useConfirm();
const toasts = useToasts();
const KEY = ['woo', 'logs'];

const source = ref('');
const page = ref(1);

const files = useQuery<Page<LogFile>>({
	key: () => [...KEY, source.value, page.value],
	query: () => panel.requestPage<LogFile>(withQuery('woocommerce/logs', { source: source.value || undefined, page: page.value, per_page: 20 })),
	placeholderData: (previous) => previous,
});
const sources = useQuery<string[]>({ key: [...KEY, 'sources'], query: () => fd('GET', 'logs/sources') });

const sourceOptions = computed(() => [{ value: '', label: __('All sources') }, ...(sources.data.value ?? []).map((name) => ({ value: name, label: name }))]);

const columns = computed<TableColumn[]>(() => [
	{ key: 'source', label: __('Source') },
	{ key: 'modified', label: __('Last written'), hideOnMobile: true },
	{ key: 'size', label: __('Size'), align: 'right' },
	{ key: 'actions', label: __('Actions'), srOnly: true, align: 'right' },
]);

const size = (bytes: number) => (bytes > 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/* One file ------------------------------------------------------------------------------------------- */

const open = ref<LogFile | null>(null);
const linePage = ref(1);
const search = ref('');
const lines = useQuery<Page<string>>({
	key: () => [...KEY, 'file', open.value?.id ?? '', linePage.value, search.value],
	query: async () => {
		const data = await fd<{ lines: string[] }>('GET', withQuery(`logs/${open.value?.id}`, { page: linePage.value, search: search.value || undefined }));

		return { items: data.lines, total: data.lines.length, totalPages: 1 };
	},
	enabled: () => open.value !== null,
});
const panelOpen = computed({ get: () => open.value !== null, set: (value: boolean) => !value && (open.value = null) });

function read(file: LogFile): void {
	open.value = file;
	linePage.value = 1;
	search.value = '';
}

async function download(file: LogFile): Promise<void> {
	try {
		const data = await fd<{ name: string; content: string }>('GET', `logs/${file.id}/download`);

		downloadText(data.name, data.content, 'text/plain;charset=utf-8');
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}

async function remove(file: LogFile): Promise<void> {
	if (!(await confirm({ title: sprintf(__('Delete the log %s?'), file.source), message: __('The file is deleted for good.'), confirmLabel: __('Delete'), danger: true }))) {
		return;
	}

	try {
		await fd('DELETE', `logs/${file.id}`);
		refreshQueries(cache, KEY);
		toasts.success(__('Log deleted'));
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}
</script>

<template>
	<Notice v-if="files.error.value" tone="warning">{{ errorMessage(files.error.value) }}</Notice>
	<Card v-else flush>
		<div class="fd:flex fd:flex-wrap fd:items-end fd:gap-3 fd:p-4">
			<FormField :label="__('Source')" class="fd:w-full fd:sm:w-64">
				<Select :model-value="source" :options="sourceOptions" @update:model-value="(source = $event), (page = 1)" />
			</FormField>
		</div>
		<div class="fd:border-t fd:border-ui-border">
			<Table :columns="columns" :rows="files.data.value?.items ?? []" row-key="id" :loading="files.isPending.value" :caption="__('Logs')">
				<template #cell-source="{ row }">
					<button type="button" class="fd:min-h-11 fd:text-left fd:font-medium fd:text-ui-text fd:hover:text-ui-primary" @click="read(row)">{{ row.source }}</button>
					<p class="fd:text-theme-xs fd:text-ui-muted">{{ row.id }}</p>
				</template>
				<template #cell-modified="{ row }">{{ row.modified ? formatDate(row.modified, true) : '—' }}</template>
				<template #cell-size="{ row }"><span class="fd:tabular-nums">{{ size(row.size) }}</span></template>
				<template #cell-actions="{ row }">
					<div class="fd:flex fd:justify-end fd:gap-1">
						<IconButton icon="arrow-in-down-square-half" variant="ghost" :label="sprintf(__('Download %s'), row.id)" @click="download(row)" />
						<IconButton icon="trash" variant="ghost" :label="sprintf(__('Delete %s'), row.id)" @click="remove(row)" />
					</div>
				</template>
				<template #empty><EmptyState icon="file" :title="__('No logs')" /></template>
			</Table>
		</div>
		<div v-if="(files.data.value?.totalPages ?? 1) > 1" class="fd:border-t fd:border-ui-border fd:p-4">
			<Pagination v-model="page" :total-pages="files.data.value?.totalPages ?? 1" />
		</div>
	</Card>

	<SidePanel v-model:open="panelOpen" :title="open?.source ?? ''" width="min(56rem, 96vw)">
		<div class="fd:flex fd:flex-col fd:gap-3">
			<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3">
				<div class="fd:w-full fd:sm:w-auto fd:sm:grow"><SearchField :model-value="search" :label="__('Search this log')" @update:model-value="(search = $event), (linePage = 1)" /></div>
				<Button v-if="open" size="sm" variant="outline" icon="arrow-in-down-square-half" class="fd:w-full fd:sm:w-auto fd:max-sm:min-h-11" @click="download(open)">{{ __('Download') }}</Button>
			</div>
			<Skeleton v-if="lines.isPending.value" height="20rem" />
			<pre v-else class="fd:max-h-[60dvh] fd:relative fd:overflow-auto fd:rounded-xl fd:bg-ui-surface-muted fd:p-3 fd:font-mono fd:text-theme-xs fd:whitespace-pre-wrap fd:break-words fd:text-ui-text">{{ (lines.data.value?.items ?? []).join('\n') || __('Nothing here.') }}</pre>
			<div class="fd:flex fd:justify-between fd:gap-2">
				<Button size="sm" variant="outline" :disabled="linePage === 1" @click="linePage--">{{ __('Earlier lines') }}</Button>
				<Button size="sm" variant="outline" :disabled="(lines.data.value?.items.length ?? 0) < 200" @click="linePage++">{{ __('Later lines') }}</Button>
			</div>
		</div>
	</SidePanel>
</template>
