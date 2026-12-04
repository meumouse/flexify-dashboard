<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useConfirm } from '@/composables/useConfirm';
import { errorMessage } from '@/core/errors';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import { useSessionStore } from '@/stores/session';
import Avatar from '@/ui/Avatar.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import EmptyState from '@/ui/EmptyState.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Pagination from '@/ui/Pagination.vue';
import Segmented from '@/ui/Segmented.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Spinner from '@/ui/Spinner.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import Tabs from '@/ui/Tabs.vue';
import BatchEditModal from './BatchEditModal.vue';
import BulkBar from './BulkBar.vue';
import PostPreview from './PostPreview.vue';
import PostRowMenu, { type RowAction } from './PostRowMenu.vue';
import PostStatusMenu from './PostStatusMenu.vue';
import PostTitleCell from './PostTitleCell.vue';
import PostsCalendar from './PostsCalendar.vue';
import PostsSettings from './PostsSettings.vue';
import QuickEditModal from './QuickEditModal.vue';
import { useRouteFilters } from '@/composables/useRouteFilters';
import { useSearchDraft } from '@/composables/useSearchDraft';
import { useSelection } from '@/composables/useSelection';
import { columnLabel, defaultFilters, flattenPosts, newPostUrl, titleOf, toQuery } from './postsData';
import { usePostColumns, useViewMode, type ViewMode } from './preferences';
import { usePostMutations, usePostsList } from './queries';
import { postsScreen } from './screen';
import type { PostRow, PostTerm, PostsFilters } from './types';

/**
 * The posts screen: the list WordPress would have rendered, with the views, columns and row actions
 * the site's plugins gave it, plus quick edits and acting on several posts at once. It also reads as
 * a list beside one open post (wide screens) and as an editorial calendar.
 *
 * On a phone the table is a list of cards, the settings and menus open as sheets, and the reading
 * layout gives way to the table: there is no room for two panes.
 */
const screen = postsScreen();
const session = useSessionStore();
const confirm = useConfirm();

const { filters, setFilters } = useRouteFilters<PostsFilters>(defaultFilters(screen.hierarchical));
const params = computed(() => toQuery(screen.postType.name, filters.value));
const list = usePostsList(params);
const payload = computed(() => list.data.value);

const { columns, toggleColumn, moveColumn, expandAll, setExpandAll } = usePostColumns(screen.postType.name, () => Object.values(payload.value?.columns ?? {}));
const { mode, setMode, wide } = useViewMode();
const { update, bulk, duplicate, publish, remove, restore, emptyTrash } = usePostMutations();
const route = useRoute();
const router = useRouter();

const expanded = ref<number[]>([]);
const rows = computed(() => flattenPosts(payload.value?.items ?? [], expanded.value, expandAll.value));
const { selected, all, toggle, clear, isSelected } = useSelection(() => rows.value.map((row) => row.id));
/** With no parent on the page the expander has nothing to open, and its empty slot would only push every title away from its header. */
const hasParents = computed(() => rows.value.some((row) => row.children?.length));
const selectedPosts = computed(() => rows.value.filter((row) => selected.value.includes(row.id)));

const batchOpen = ref(false);
const quickOpen = ref(false);
const quickPost = ref<PostRow | null>(null);
const currentId = ref<number | null>(null);
const current = computed(() => rows.value.find((row) => row.id === currentId.value) ?? rows.value[0] ?? null);

const title = screen.postType.labels?.name ?? __('Posts');
const searchLabel = screen.postType.labels?.search_items ?? __('Search posts');
const newUrl = newPostUrl(session.urls.admin, screen.postType.name);
const total = computed(() => payload.value?.total ?? 0);
const pages = computed(() => Math.max(1, payload.value?.pages ?? 1));

function apply(patch: Partial<PostsFilters>): void {
	clear();
	setFilters({ ...patch, page: patch.page ?? 1 });
}

const search = useSearchDraft(
	() => filters.value.search,
	(value) => apply({ search: value }),
);
const view = computed({ get: () => filters.value.view, set: (value: string) => apply({ view: value }) });
const page = computed({ get: () => filters.value.page, set: (value: number) => setFilters({ page: value }) });

const tabs = computed(() => {
	const views = Object.values(payload.value?.views ?? {}).map((entry) => ({ value: entry.value, label: htmlToText(entry.label) }));

	return views.length ? views : [{ value: 'all', label: __('All') }];
});

const modes = computed(() => [
	{ value: 'table', label: __('List') },
	...(wide.value ? [{ value: 'sidebar', label: __('Reading') }] : []),
	{ value: 'calendar', label: __('Calendar') },
]);
const layout = computed({ get: () => mode.value, set: (value: string) => setMode(value as ViewMode) });

const tableColumns = computed<TableColumn[]>(() => [
	{ key: 'fd_select', label: __('Select'), srOnly: true },
	...columns.value
		.filter((column) => column.active && column.key !== 'post_actions' && column.key !== 'cb')
		.map<TableColumn>((column) => ({ key: column.key, label: columnLabel(column), hideOnMobile: !['title', 'status', 'date'].includes(column.key) })),
	{ key: 'fd_actions', label: __('Actions'), srOnly: true, align: 'right' },
]);

/** Cells the screen does not know were rendered by WordPress and the site's plugins. */
const customKeys = computed(() => tableColumns.value.map((column) => column.key).filter((key) => !['fd_select', 'fd_actions', 'title', 'status', 'author', 'date'].includes(key)));

/** A taxonomy column arrives as a list of terms; anything else is markup. */
const termsOf = (row: PostRow, key: string): PostTerm[] | null => (Array.isArray(row[key]) ? (row[key] as PostTerm[]) : null);

function toggleExpanded(id: number): void {
	expanded.value = expanded.value.includes(id) ? expanded.value.filter((entry) => entry !== id) : [...expanded.value, id];
}

function changeStatus(post: PostRow, status: string): void {
	update.mutate({ post, data: { status }, message: __('Item status updated') });
}

function runBulk(posts: PostRow[], action: (post: PostRow) => Promise<unknown>, message: string): void {
	bulk.mutate({ posts, action, message });
	clear();
}

async function askThenRemove(posts: PostRow[]): Promise<void> {
	const single = posts.length === 1;
	const trashed = single && posts[0].single_status === 'trash';
	const confirmed = await confirm({
		title: trashed ? __('Delete permanently?') : __('Move to the trash?'),
		message: single
			? trashed
				? __('This item will be deleted for good. There is no undo.')
				: __('You can restore it from the trash later.')
			: sprintf(__('%d item(s) will be moved to the trash. Items already there are deleted for good.'), posts.length),
		confirmLabel: trashed ? __('Delete permanently') : __('Move to the trash'),
		danger: true,
	});

	if (confirmed) {
		runBulk(posts, remove, single ? (trashed ? __('Item deleted') : __('Item moved to the trash')) : __('Items deleted'));
	}
}

function onRowAction(post: PostRow, action: RowAction): void {
	if (action === 'quick-edit') {
		quickPost.value = post;
		quickOpen.value = true;
	} else if (action === 'revisions') {
		void router.push({ path: `/revisions/${post.id}`, query: route.query });
	} else if (action === 'duplicate') {
		runBulk([post], duplicate, __('Item duplicated'));
	} else if (action === 'restore') {
		runBulk([post], restore, __('Item restored'));
	} else {
		void askThenRemove([post]);
	}
}

async function askThenEmptyTrash(): Promise<void> {
	const confirmed = await confirm({
		title: __('Empty the trash?'),
		message: __('Everything in the trash of this list is deleted for good. There is no undo.'),
		confirmLabel: __('Empty trash'),
		danger: true,
	});

	if (confirmed) {
		clear();
		emptyTrash.mutate(screen.postType.rest_base);
	}
}

const STATUS_DOTS: Record<string, string> = { publish: 'bg-success-500', future: 'bg-brand-500', pending: 'bg-warning-500', trash: 'bg-error-500' };
</script>

<template>
	<PageHeader :title="title" :description="mode === 'calendar' ? '' : sprintf(__('%s item(s)'), String(total))">
		<template #actions>
			<PostsSettings
				v-if="mode === 'table'"
				:filters="filters"
				:columns="columns"
				:expand-all="expandAll"
				:hierarchical="screen.hierarchical"
				:supports-categories="screen.supportsCategories"
				@change="apply"
				@toggle-column="toggleColumn"
				@move-column="moveColumn"
				@expand-all="setExpandAll"
			/>
			<Segmented v-model="layout" :options="modes" :label="__('Layout')" size="md" />
			<Button :href="newUrl" icon="plus" class="max-sm:min-h-11">{{ screen.postType.labels?.new_item ?? __('Add new') }}</Button>
		</template>
	</PageHeader>

	<div class="mt-6">
		<Notice v-if="list.error.value && mode !== 'calendar'" tone="error" class="mb-4">{{ errorMessage(list.error.value) }}</Notice>

		<PostsCalendar v-if="mode === 'calendar'" :rest-base="screen.postType.rest_base" />

		<!--
			The reading layout fills the window below the top bar and the page header (13.5rem with the
			main padding), so the list and the preview scroll inside their cards and the page does not.
			Both cards are `relative` because each list row has an `sr-only` label, which is absolutely
			positioned: without a positioned ancestor inside the card, `overflow-hidden` does not clip
			it, and the labels of the rows below the fold stretch the page past the shell.
		-->
		<div v-else-if="mode === 'sidebar'" class="flex h-[calc(100dvh-13.5rem)] min-h-[32rem] gap-6">
			<Card flush class="relative flex w-96 shrink-0 flex-col overflow-hidden" body-class="flex min-h-0 flex-1 flex-col">
				<div class="flex flex-col gap-3 p-4">
					<Input v-model="search" type="search" icon="search" :placeholder="searchLabel" :aria-label="searchLabel" />
					<Tabs v-model="view" :tabs="tabs" variant="pills" :label="__('Views')">
						<BulkBar v-if="selected.length" :count="selected.length" class="mb-2" @clear="clear">
							<IconButton icon="edit" :label="__('Edit')" size="sm" @click="batchOpen = true" />
							<IconButton icon="trash" :label="__('Delete')" size="sm" @click="askThenRemove(selectedPosts)" />
						</BulkBar>
						<div class="flex items-center justify-between text-theme-xs text-ui-muted">
							<span>{{ sprintf(__('Page %1$s of %2$s'), String(filters.page), String(pages)) }}</span>
							<span class="flex items-center gap-1">
								<IconButton icon="chevron-left" :label="__('Previous page')" size="sm" :disabled="filters.page <= 1" @click="page = filters.page - 1" />
								<IconButton icon="chevron-right" :label="__('Next page')" size="sm" :disabled="filters.page >= pages" @click="page = filters.page + 1" />
							</span>
						</div>
					</Tabs>
				</div>
				<div class="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
					<div v-if="list.isPending.value" class="flex flex-col gap-2"><Skeleton v-for="index in 6" :key="index" height="3.5rem" rounded="card" /></div>
					<EmptyState v-else-if="!rows.length" icon="file-detail" :title="__('Nothing found')" />
					<ul v-else class="flex flex-col gap-1">
						<li v-for="post in rows" :key="post.id" :class="['flex items-start gap-3 rounded-xl p-3', current?.id === post.id ? 'bg-ui-primary/10' : 'hover:bg-ui-surface-muted']">
							<Checkbox :model-value="isSelected(post.id)" @update:model-value="(value: boolean) => toggle(post.id, value)">
								<span class="sr-only">{{ sprintf(__('Select %s'), titleOf(post)) }}</span>
							</Checkbox>
							<button type="button" class="min-w-0 flex-1 text-left" :aria-current="current?.id === post.id ? 'true' : undefined" @click="currentId = post.id">
								<span class="block truncate text-theme-sm font-medium text-ui-text">{{ titleOf(post) }}</span>
								<span class="mt-1 flex items-center gap-2 text-theme-xs text-ui-muted">
									<span :class="['size-1.5 shrink-0 rounded-full', STATUS_DOTS[post.status?.value ?? ''] ?? 'bg-gray-400']" aria-hidden="true" />
									<span class="truncate">{{ post.status ? htmlToText(post.status.label) : '' }} · {{ htmlToText(String(post.date ?? '')) }}</span>
								</span>
							</button>
						</li>
					</ul>
				</div>
			</Card>
			<Card flush class="relative min-w-0 flex-1 overflow-hidden" body-class="h-full">
				<PostPreview :post="current" :statuses="screen.statuses" @status="(status) => current && changeStatus(current, status)" @action="(action) => current && onRowAction(current, action)" />
			</Card>
		</div>

		<Card v-else flush>
			<div class="flex flex-col gap-4 p-4 md:p-5">
				<Tabs v-model="view" :tabs="tabs" :label="__('Views')">
					<div class="flex flex-col gap-3 @container">
						<div class="flex flex-wrap items-center gap-3">
							<Input v-model="search" type="search" icon="search" class="w-full sm:w-72" :placeholder="searchLabel" :aria-label="searchLabel" />
							<Spinner v-if="list.isLoading.value && !list.isPending.value" :size="18" :label="__('Loading…')" />
							<Checkbox v-if="rows.length" v-model="all" :label="__('Select all')" class="sm:ms-auto" />
							<Button v-if="view === 'trash' && rows.length" variant="outline" icon="trash" class="w-full sm:w-auto max-sm:min-h-11" :loading="emptyTrash.isLoading.value" @click="askThenEmptyTrash">{{ __('Empty trash') }}</Button>
						</div>

						<BulkBar v-if="selected.length" :count="selected.length" @clear="clear">
							<Button variant="outline" size="sm" icon="edit" class="max-sm:min-h-11" @click="batchOpen = true">{{ __('Edit') }}</Button>
							<Button variant="outline" size="sm" icon="check-circle" class="max-sm:min-h-11" :loading="bulk.isLoading.value" @click="runBulk(selectedPosts, publish, __('Items published'))">{{ __('Publish') }}</Button>
							<Button variant="outline" size="sm" icon="copy" class="max-sm:min-h-11" :loading="bulk.isLoading.value" @click="runBulk(selectedPosts, duplicate, __('Items duplicated'))">{{ __('Duplicate') }}</Button>
							<Button variant="danger" size="sm" icon="trash" class="max-sm:min-h-11" @click="askThenRemove(selectedPosts)">{{ __('Delete') }}</Button>
						</BulkBar>

						<Table :columns="tableColumns" :rows="rows" row-key="id" :loading="list.isPending.value" :caption="title">
							<template #cell-fd_select="{ row }">
								<Checkbox :model-value="isSelected(row.id)" class="max-sm:min-h-11 max-sm:items-center" @update:model-value="(value: boolean) => toggle(row.id, value)">
									<span class="sr-only">{{ sprintf(__('Select %s'), titleOf(row)) }}</span>
								</Checkbox>
							</template>
							<template #cell-title="{ row }">
								<PostTitleCell :post="row" :hierarchical="screen.hierarchical && hasParents" :expanded="expandAll || expanded.includes(row.id)" @toggle="toggleExpanded(row.id)" />
							</template>
							<template #cell-status="{ row }">
								<PostStatusMenu :post="row" :statuses="screen.statuses" @change="(status) => changeStatus(row, status)" />
							</template>
							<template #cell-author="{ row }">
								<span class="flex items-center gap-2 whitespace-nowrap text-theme-sm">
									<Avatar :src="row.author?.avatar_url" :name="row.author?.name ?? ''" :size="24" />
									{{ row.author?.name ? htmlToText(row.author.name) : __('Unknown author') }}
								</span>
							</template>
							<template #cell-date="{ row }">
								<span class="whitespace-nowrap text-theme-sm">{{ htmlToText(String(row.date ?? '')) }}</span>
							</template>
							<template v-for="key in customKeys" :key="key" #[`cell-${key}`]="{ row }">
								<span v-if="termsOf(row, key)?.length === 0" class="text-ui-muted">—</span>
								<span v-else-if="termsOf(row, key)" class="flex flex-wrap gap-1.5">
									<a v-for="term in termsOf(row, key)" :key="term.id" :href="term.url" class="whitespace-nowrap rounded-lg border border-ui-border px-2 py-1 text-theme-xs font-medium text-ui-primary hover:bg-ui-surface-muted">{{ htmlToText(term.title) }}</a>
								</span>
								<!-- Rendered by WordPress and the plugins on this site, printed as the markup they produced. -->
								<span v-else class="text-theme-sm" v-html="String(row[key] ?? '')" />
							</template>
							<template #cell-fd_actions="{ row }">
								<PostRowMenu :post="row" @select="(action) => onRowAction(row, action)" />
							</template>
							<template #empty>
								<EmptyState icon="file-detail" :title="__('Nothing found')" :description="__('When you create new items they will show up here.')">
									<Button :href="newUrl" icon="plus">{{ screen.postType.labels?.new_item ?? __('Add new') }}</Button>
								</EmptyState>
							</template>
						</Table>

						<div class="flex flex-wrap items-center justify-between gap-3">
							<span class="text-theme-sm text-ui-muted">{{ sprintf(__('Page %1$s of %2$s'), String(filters.page), String(pages)) }}</span>
							<Pagination v-model="page" :total-pages="pages" />
						</div>
					</div>
				</Tabs>
			</div>
		</Card>
	</div>

	<BatchEditModal v-model:open="batchOpen" :posts="selectedPosts" :statuses="screen.statuses" :supports-categories="screen.supportsCategories" :supports-tags="screen.supportsTags" @done="clear" />
	<QuickEditModal v-model:open="quickOpen" :post="quickPost" :statuses="screen.statuses" :hierarchical="screen.hierarchical" />
</template>
