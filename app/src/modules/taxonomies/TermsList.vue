<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useConfirm } from '@/composables/useConfirm';
import { useListExtensions } from '@/composables/useListExtensions';
import { useRouteFilters } from '@/composables/useRouteFilters';
import { useSearchDraft } from '@/composables/useSearchDraft';
import { useSelection } from '@/composables/useSelection';
import { bootJson } from '@/core/boot';
import { __, _n, sprintf } from '@/core/i18n';
import BulkBar from '@/modules/posts/BulkBar.vue';
import { SCREEN_SCRIPT_ID, parseScreen } from '@/shared/wp/screen';
import { flattenTree, searchTerms, type Term, type TermRow } from '@/shared/wp/termTree';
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
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Pagination from '@/ui/Pagination.vue';
import Select from '@/ui/Select.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import { useAllTerms, useTermMutations, useTermsPage } from './api';
import { postsWithTerm, taxonomyScreen } from './screen';
import TermModal from './TermModal.vue';

/**
 * The terms of a taxonomy — categories, tags, or whatever a plugin registered: search, the tree of
 * a taxonomy with levels, adding and changing a term in a dialog, and deleting one or many.
 *
 * A taxonomy with levels is read whole and paged here, because a tree cannot be drawn from one page
 * of it; one without levels is paged by the server.
 */

const PER_PAGE = 30;
const DEFAULTS = { search: '', page: 1, sort: 'name:asc' };

const screen = taxonomyScreen();
const classicUrl = parseScreen(bootJson<unknown>(SCREEN_SCRIPT_ID, null)).classicUrl;
const route = useRoute();
const router = useRouter();
const confirm = useConfirm();
const { filters, setFilters } = useRouteFilters(DEFAULTS);
const { remove } = useTermMutations();

const params = computed(() => {
	const [orderby, order] = filters.value.sort.split(':');

	return { search: filters.value.search, page: filters.value.page, per_page: PER_PAGE, orderby: orderby ?? 'name', order: order ?? 'asc' };
});

const paged = useTermsPage(params, !screen.hierarchical);
const whole = useAllTerms(screen.hierarchical);
const allTerms = computed<Term[]>(() => whole.data.value ?? []);

/** In a tree, a search shows the matches side by side: their place in the tree would hide most of them. */
const treeRows = computed<TermRow[]>(() => (filters.value.search ? searchTerms(allTerms.value, filters.value.search).map((term) => ({ ...term, depth: 0 })) : flattenTree(allTerms.value)));

const rows = computed<TermRow[]>(() => {
	if (!screen.hierarchical) {
		return (paged.data.value?.items ?? []).map((term) => ({ ...term, depth: 0 }));
	}

	return treeRows.value.slice((filters.value.page - 1) * PER_PAGE, filters.value.page * PER_PAGE);
});

const total = computed(() => (screen.hierarchical ? treeRows.value.length : (paged.data.value?.total ?? 0)));
const totalPages = computed(() => (screen.hierarchical ? Math.max(1, Math.ceil(treeRows.value.length / PER_PAGE)) : (paged.data.value?.totalPages ?? 1)));
const source = computed(() => (screen.hierarchical ? whole : paged));

/** The default term cannot be deleted, so it cannot be picked for deletion either. */
const deletable = (term: Term) => screen.can.delete && term.id !== screen.default_term;
const { selected, all, toggle, clear, isSelected } = useSelection(() => rows.value.filter(deletable).map((row) => row.id));

// What other plugins add to WordPress's list of the terms of this taxonomy.
const extensions = useListExtensions({ list: 'terms', type: screen.name }, () => rows.value.map((row) => row.id), {
	onDone: () => {
		clear();
		void source.value.refetch();
	},
});

function apply(patch: Partial<typeof DEFAULTS>): void {
	clear();
	setFilters({ ...patch, page: patch.page ?? 1 });
}

const search = useSearchDraft(
	() => filters.value.search,
	(value) => apply({ search: value }),
);

const page = computed({ get: () => filters.value.page, set: (value: number) => setFilters({ page: value }) });
const sort = computed({ get: () => filters.value.sort, set: (value: string) => apply({ sort: value }) });

const sortOptions = [
	{ value: 'name:asc', label: __('Name, A to Z') },
	{ value: 'name:desc', label: __('Name, Z to A') },
	{ value: 'count:desc', label: __('Most used first') },
];

const columns = computed<TableColumn[]>(() => [
	...(screen.can.delete ? [{ key: 'select', label: __('Select'), srOnly: true }] : []),
	{ key: 'name', label: __('Name') },
	{ key: 'description', label: __('Description'), hideOnMobile: true },
	{ key: 'slug', label: __('Slug'), hideOnMobile: true },
	{ key: 'count', label: __('Count') },
	...extensions.columns.value.map<TableColumn>((column) => ({ key: column.slot, label: column.label })),
	{ key: 'actions', label: __('Actions'), srOnly: true, align: 'right' },
]);

/** The dialog is a route, so the address of a term can be shared and "back" closes it. */
const editingId = computed(() => (route.name === 'term' ? Number(route.params.id) : 0));
const editing = computed<Term | null>(() => (editingId.value ? ([...allTerms.value, ...(paged.data.value?.items ?? [])].find((term) => term.id === editingId.value) ?? null) : null));

const modalOpen = computed({
	get: () => route.name === 'new' || (route.name === 'term' && editing.value !== null),
	set: (value: boolean) => {
		if (!value) {
			void router.push({ path: '/', query: route.query });
		}
	},
});

function rowItems(term: Term): DropdownItem[] {
	return [
		...(screen.can.edit ? [{ id: 'edit', label: __('Edit'), icon: 'edit' }] : []),
		...(screen.public && term.link ? [{ id: 'view', label: __('View on the site'), icon: 'arrow-up-right', href: term.link, newTab: true }] : []),
		...(screen.can.delete ? [{ id: 'separator', label: '', separator: true }, { id: 'delete', label: __('Delete'), icon: 'trash', danger: true, disabled: term.id === screen.default_term }] : []),
		...extensions.rowActions(term.id),
	];
}

async function askThenRemove(ids: number[]): Promise<void> {
	const confirmed = await confirm({
		title: _n('Delete this term?', 'Delete these terms?', ids.length),
		message: sprintf(_n('%d term will be deleted for good. The posts that have it keep everything else.', '%d terms will be deleted for good. The posts that have them keep everything else.', ids.length), ids.length),
		confirmLabel: __('Delete'),
		danger: true,
	});

	if (confirmed) {
		remove.mutate(ids);
		clear();
	}
}

function onRowAction(term: Term, id: string): void {
	if (id === 'edit') {
		void router.push({ name: 'term', params: { id: term.id }, query: route.query });
	} else if (id === 'delete') {
		void askThenRemove([term.id]);
	}
}

const extras = computed(() => (screen.plugin_extras.fields ? [__('fields in the form')] : []));
</script>

<template>
	<PageHeader :title="screen.labels.name" :description="sprintf(_n('%s term', '%s terms', total), String(total))">
		<template v-if="screen.can.edit" #actions>
			<Button icon="plus" class="fd:max-sm:h-11" @click="router.push({ name: 'new', query: route.query })">{{ screen.labels.add_new_item || __('Add term') }}</Button>
		</template>
	</PageHeader>

	<Notice v-if="extras.length" tone="info" class="fd:mt-6" :title="__('Added by plugins')" data-testid="plugin-extras">
		{{ __('Plugins add to the classic screen of this taxonomy what is not shown here:') }} {{ extras.join(', ') }}.
		<Link :href="classicUrl">{{ __('Open the classic screen') }}</Link>
	</Notice>

	<Card flush class="fd:mt-6">
		<div class="fd:flex fd:flex-col fd:gap-3 fd:p-4 fd:@container fd:md:p-5">
			<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3">
				<Input v-model="search" type="search" icon="search" class="fd:w-full fd:sm:w-72" :placeholder="screen.labels.search_items || __('Search terms')" :aria-label="screen.labels.search_items || __('Search terms')" />
				<Select v-model="sort" :options="sortOptions" :aria-label="__('Sort')" class="fd:w-full fd:sm:w-52" :disabled="screen.hierarchical" />
				<Checkbox v-if="screen.can.delete && rows.length" v-model="all" :label="__('Select all')" class="fd:sm:ms-auto" />
			</div>

			<BulkBar v-if="selected.length" :count="selected.length" @clear="clear">
				<BulkActionsMenu :actions="extensions.bulkActions.value" :loading="extensions.isRunning.value" @select="extensions.run($event, selected)" />
				<Button variant="danger" size="sm" icon="trash" class="fd:max-sm:min-h-11" :loading="remove.isLoading.value" @click="askThenRemove(selected)">{{ __('Delete') }}</Button>
			</BulkBar>

			<Table :columns="columns" :rows="rows" row-key="id" :loading="source.isPending.value" :error="source.error.value" :caption="screen.labels.name">
				<template #cell-select="{ row }">
					<Checkbox v-if="deletable(row)" :model-value="isSelected(row.id)" class="fd:max-sm:min-h-11 fd:max-sm:items-center" @update:model-value="(value: boolean) => toggle(row.id, value)">
						<span class="fd:sr-only">{{ sprintf(__('Select %s'), row.name) }}</span>
					</Checkbox>
				</template>
				<template #cell-name="{ row }">
					<span class="fd:flex fd:min-w-0 fd:items-center fd:gap-2" :style="{ paddingInlineStart: `${row.depth * 1.25}rem` }">
						<span v-if="row.depth" class="fd:text-ui-muted" aria-hidden="true">—</span>
						<RouterLink
							v-if="screen.can.edit"
							:to="{ name: 'term', params: { id: row.id }, query: route.query }"
							class="fd:flex fd:min-h-11 fd:min-w-0 fd:items-center fd:rounded-lg fd:text-left fd:text-theme-sm fd:font-medium fd:text-ui-text fd:hover:underline fd:focus-visible:outline-2 fd:focus-visible:outline-ui-primary"
						>
							<span class="fd:truncate">{{ row.name }}</span>
						</RouterLink>
						<span v-else class="fd:truncate fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ row.name }}</span>
						<Badge v-if="row.id === screen.default_term" tone="info">{{ __('Default') }}</Badge>
					</span>
				</template>
				<template #cell-description="{ row }">
					<p class="fd:line-clamp-2 fd:max-w-md fd:text-left fd:text-theme-sm fd:text-ui-muted">{{ row.description || '—' }}</p>
				</template>
				<template #cell-slug="{ row }">
					<span class="fd:break-all fd:text-theme-sm fd:text-ui-muted">{{ row.slug }}</span>
				</template>
				<template #cell-count="{ row }">
					<a v-if="row.count && postsWithTerm(screen, row.slug)" :href="postsWithTerm(screen, row.slug)" class="fd:text-theme-sm fd:text-ui-primary fd:hover:underline">{{ row.count }}</a>
					<span v-else class="fd:text-theme-sm fd:text-ui-muted">{{ row.count }}</span>
				</template>
				<template v-for="column in extensions.columns.value" #[`cell-${column.slot}`]="{ row }">
					<ExtensionCell :column="column.key" :html="extensions.cell(row.id, column.key)" :loading="extensions.isLoading.value" />
				</template>
				<template #cell-actions="{ row }">
					<Dropdown v-if="rowItems(row).length" :items="rowItems(row)" :label="sprintf(__('Actions for %s'), row.name)" sheet @select="(id: string) => onRowAction(row, id)">
						<template #trigger="{ toggle: openMenu, attrs }">
							<IconButton icon="dots-vertical" :label="sprintf(__('Actions for %s'), row.name)" size="sm" class="fd:max-sm:size-11" v-bind="attrs" @click="openMenu" />
						</template>
					</Dropdown>
				</template>
				<template #empty>
					<EmptyState icon="tag" :title="screen.labels.not_found || __('No terms found')" :description="filters.search ? __('Try another search.') : __('Terms group your content so people can find it.')" />
				</template>
			</Table>

			<p v-if="screen.can.delete && screen.default_term" class="fd:text-theme-xs fd:text-ui-muted">
				{{ __('The default term cannot be deleted: WordPress gives it to content that has none. Choose another default in Settings → Writing first.') }}
			</p>

			<Pagination v-model="page" :total-pages="totalPages" />
		</div>
	</Card>

	<TermModal v-model:open="modalOpen" :term="editing" :terms="screen.hierarchical ? allTerms : []" />
</template>
