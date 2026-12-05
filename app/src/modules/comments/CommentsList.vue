<script setup lang="ts">
import { computed } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useListExtensions } from '@/composables/useListExtensions';
import { __, sprintf } from '@/core/i18n';
import BulkBar from '@/modules/posts/BulkBar.vue';
import { dateTimeText } from '@/core/tasks';
import { useRouteFilters } from '@/composables/useRouteFilters';
import { useSearchDraft } from '@/composables/useSearchDraft';
import { useSelection } from '@/composables/useSelection';
import Avatar from '@/ui/Avatar.vue';
import Badge from '@/ui/Badge.vue';
import BulkActionsMenu from '@/ui/BulkActionsMenu.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import ExtensionCell from '@/ui/ExtensionCell.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Pagination from '@/ui/Pagination.vue';
import Select from '@/ui/Select.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import Tabs from '@/ui/Tabs.vue';
import { LIST_DEFAULTS, STATUSES, STATUS_TONES, excerptOf, postOf, postTitleOf, statusLabels, type Comment, type CommentStatus } from './comments';
import { useCommentCounts, useCommentMutations, useComments } from './queries';

/**
 * Every comment the site received, what it was left on, and the moderation decisions that can be
 * made about it one at a time or in bulk. On a phone the rows are cards; a comment opens on its own
 * route, and back returns here with the filters as they were.
 */
const confirm = useConfirm();
const labels = statusLabels();
const { filters, setFilters } = useRouteFilters(LIST_DEFAULTS);

const comments = useComments(filters);
const counts = useCommentCounts(() => filters.value.search);
const { bulk, setStatus, remove } = useCommentMutations();

const rows = computed(() => comments.data.value?.items ?? []);
const total = computed(() => comments.data.value?.total ?? 0);
const inTrash = computed(() => filters.value.status === 'trash');
const { selected, all, toggle, clear, isSelected } = useSelection(() => rows.value.map((row) => row.id));

// What other plugins add to WordPress's list of comments.
const extensions = useListExtensions({ list: 'comments' }, () => rows.value.map((row) => row.id), {
	onDone: () => {
		clear();
		void comments.refetch();
	},
});

function apply(patch: Partial<typeof LIST_DEFAULTS>): void {
	clear();
	setFilters({ ...patch, page: patch.page ?? 1 });
}

const search = useSearchDraft(
	() => filters.value.search,
	(value) => apply({ search: value }),
);

const status = computed({ get: () => filters.value.status, set: (value: string) => apply({ status: value }) });
const page = computed({ get: () => filters.value.page, set: (value: number) => setFilters({ page: value }) });
const sort = computed({
	get: () => `${filters.value.orderby}:${filters.value.order}`,
	set: (value: string) => {
		const [orderby, order] = value.split(':');

		apply({ orderby, order });
	},
});

const sortOptions = [
	{ value: 'date:desc', label: __('Newest first') },
	{ value: 'date:asc', label: __('Oldest first') },
];

const tabs = computed(() => [
	{ value: 'all', label: __('All') },
	...STATUSES.map((value) => {
		const count = counts.data.value?.[value];

		return { value, label: count === undefined ? labels[value] : `${labels[value]} (${count})` };
	}),
]);

const columns = computed<TableColumn[]>(() => [
	{ key: 'select', label: __('Select'), srOnly: true },
	{ key: 'author', label: __('Author') },
	{ key: 'content', label: __('Comment') },
	{ key: 'post', label: __('In reply to'), hideOnMobile: true },
	{ key: 'status', label: __('Status') },
	...extensions.columns.value.map<TableColumn>((column) => ({ key: column.slot, label: column.label })),
	{ key: 'date', label: __('Date') },
	{ key: 'actions', label: __('Actions'), srOnly: true, align: 'right' },
]);

function run(ids: number[], action: (id: number) => Promise<unknown>, message: string): void {
	bulk.mutate({ ids, action, message });
	clear();
}

async function askThenRemove(ids: number[], trashed: boolean): Promise<void> {
	const confirmed = await confirm({
		title: trashed ? __('Delete permanently?') : __('Move to the trash?'),
		message: trashed ? sprintf(__('%d comment(s) will be deleted for good. There is no undo.'), ids.length) : sprintf(__('%d comment(s) will be moved to the trash.'), ids.length),
		confirmLabel: trashed ? __('Delete permanently') : __('Move to the trash'),
		danger: true,
	});

	if (confirmed) {
		run(ids, remove(trashed), trashed ? __('Comments deleted') : __('Comments moved to the trash'));
	}
}

/** What one comment can become from where it is: the statuses it is not in, then out of the list. */
function rowItems(comment: Comment): DropdownItem[] {
	const moves: { status: CommentStatus; label: string; icon: string }[] = [
		{ status: 'approved', label: __('Approve'), icon: 'check-circle' },
		{ status: 'hold', label: __('Unapprove'), icon: 'clock' },
		{ status: 'spam', label: __('Mark as spam'), icon: 'alert-triangle' },
	];

	return [
		{ id: 'open', label: __('Open'), icon: 'edit', to: `/comment/${comment.id}` },
		...moves.filter((move) => move.status !== comment.status).map((move) => ({ id: move.status, label: move.label, icon: move.icon })),
		{ id: 'separator', label: '', separator: true },
		{ id: 'remove', label: comment.status === 'trash' ? __('Delete permanently') : __('Move to the trash'), icon: 'trash', danger: true },
		...extensions.rowActions(comment.id),
	];
}

const MESSAGES: Record<string, () => string> = {
	approved: () => __('Comment approved'),
	hold: () => __('Comment unapproved'),
	spam: () => __('Comment marked as spam'),
};

function onRowAction(comment: Comment, id: string): void {
	if (id === 'remove') {
		void askThenRemove([comment.id], comment.status === 'trash');
	} else if (id in MESSAGES) {
		run([comment.id], setStatus(id as CommentStatus), MESSAGES[id]());
	}
}
</script>

<template>
	<PageHeader :title="__('Comments')" :description="sprintf(__('%s comment(s)'), String(total))" />

	<Card flush class="fd:mt-6">
		<div class="fd:flex fd:flex-col fd:gap-4 fd:p-4 fd:md:p-5">
			<Tabs v-model="status" :tabs="tabs" :label="__('Comment status')">
				<div class="fd:flex fd:flex-col fd:gap-3 fd:@container">
					<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3">
						<Input v-model="search" type="search" icon="search" class="fd:w-full fd:sm:w-72" :placeholder="__('Search comments')" :aria-label="__('Search comments')" />
						<Select v-model="sort" :options="sortOptions" :aria-label="__('Sort')" class="fd:w-full fd:sm:w-48" />
						<Checkbox v-if="rows.length" v-model="all" :label="__('Select all')" class="fd:sm:ms-auto" />
					</div>

					<BulkBar v-if="selected.length" :count="selected.length" @clear="clear">
						<Button variant="outline" size="sm" icon="check-circle" class="fd:max-sm:min-h-11" :loading="bulk.isLoading.value" @click="run(selected, setStatus('approved'), __('Comments approved'))">{{ __('Approve') }}</Button>
						<Button variant="outline" size="sm" icon="clock" class="fd:max-sm:min-h-11" :loading="bulk.isLoading.value" @click="run(selected, setStatus('hold'), __('Comments held for moderation'))">{{ __('Unapprove') }}</Button>
						<Button variant="outline" size="sm" icon="alert-triangle" class="fd:max-sm:min-h-11" :loading="bulk.isLoading.value" @click="run(selected, setStatus('spam'), __('Comments marked as spam'))">{{ __('Spam') }}</Button>
						<BulkActionsMenu :actions="extensions.bulkActions.value" :loading="extensions.isRunning.value" @select="extensions.run($event, selected)" />
						<Button variant="danger" size="sm" icon="trash" class="fd:max-sm:min-h-11" @click="askThenRemove(selected, inTrash)">{{ inTrash ? __('Delete permanently') : __('Move to the trash') }}</Button>
					</BulkBar>

					<Table :columns="columns" :rows="rows" row-key="id" :loading="comments.isPending.value" :error="comments.error.value" :caption="__('Comments')" :aria-busy="comments.isLoading.value">
						<template #cell-select="{ row }">
							<Checkbox :model-value="isSelected(row.id)" class="fd:max-sm:min-h-11 fd:max-sm:items-center" @update:model-value="(value: boolean) => toggle(row.id, value)">
								<span class="fd:sr-only">{{ sprintf(__('Select the comment by %s'), row.author_name || __('Anonymous')) }}</span>
							</Checkbox>
						</template>
						<template #cell-author="{ row }">
							<RouterLink :to="`/comment/${row.id}`" class="fd:flex fd:min-w-0 fd:items-center fd:gap-3 fd:rounded-lg fd:text-left fd:hover:underline fd:focus-visible:outline-2 fd:focus-visible:outline-ui-primary">
								<Avatar :src="row.author_avatar_urls?.['48']" :name="row.author_name" :size="32" />
								<span class="fd:min-w-0">
									<span class="fd:block fd:truncate fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ row.author_name || __('Anonymous') }}</span>
									<span v-if="row.author_email" class="fd:block fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ row.author_email }}</span>
								</span>
							</RouterLink>
						</template>
						<template #cell-content="{ row }">
							<p class="fd:line-clamp-2 fd:max-w-xl fd:text-left fd:text-theme-sm fd:text-ui-muted">{{ excerptOf(row) }}</p>
						</template>
						<template #cell-post="{ row }">
							<a v-if="postOf(row)" :href="postOf(row)?.link" target="_blank" rel="noopener" class="fd:line-clamp-2 fd:max-w-48 fd:text-theme-sm fd:text-ui-primary fd:hover:underline">{{ postTitleOf(row) }}</a>
							<span v-else class="fd:text-ui-muted">—</span>
						</template>
						<template #cell-status="{ row }">
							<Badge :tone="STATUS_TONES[row.status] ?? 'neutral'">{{ labels[row.status] ?? row.status }}</Badge>
						</template>
						<template v-for="column in extensions.columns.value" #[`cell-${column.slot}`]="{ row }">
							<ExtensionCell :column="column.key" :html="extensions.cell(row.id, column.key)" :loading="extensions.isLoading.value" />
						</template>
						<template #cell-date="{ row }">
							<span class="fd:whitespace-nowrap fd:text-theme-sm">{{ dateTimeText(row.date) }}</span>
						</template>
						<template #cell-actions="{ row }">
							<Dropdown :items="rowItems(row)" :label="sprintf(__('Actions for the comment by %s'), row.author_name || __('Anonymous'))" sheet @select="(id: string) => onRowAction(row, id)">
								<template #trigger="{ toggle: open, attrs }">
									<IconButton icon="dots-vertical" :label="sprintf(__('Actions for the comment by %s'), row.author_name || __('Anonymous'))" size="sm" class="fd:max-sm:size-11" v-bind="attrs" @click="open" />
								</template>
							</Dropdown>
						</template>
						<template #empty>
							<EmptyState icon="message" :title="__('No comments here')" :description="__('Comments left on this site show up here.')" />
						</template>
					</Table>

					<Pagination v-model="page" :total-pages="comments.data.value?.totalPages ?? 1" />
				</div>
			</Tabs>
		</div>
	</Card>
</template>
