<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import { useConfirm } from '@/composables/useConfirm';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Dropdown from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Link from '@/ui/Link.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Pagination from '@/ui/Pagination.vue';
import Table from '@/ui/Table.vue';
import SearchBox from '@/ui/SearchBox.vue';
import { useRouteFilters } from '@/composables/useRouteFilters';
import { useMenuList, useMenuMutations, type CustomMenu } from './api';
import { describeAudience } from './audience';

/** The custom admin menus this site has, and who each one is for. */
const router = useRouter();
const confirm = useConfirm();
const { filters, setFilters } = useRouteFilters({ search: '', page: 1, per_page: 20 });
const list = useMenuList(() => filters.value);
const { save, remove, flushCache } = useMenuMutations();

const rows = computed(() => list.data.value?.items ?? []);
const totalPages = computed(() => list.data.value?.totalPages ?? 1);
const page = computed({ get: () => filters.value.page, set: (value: number) => setFilters({ page: value }) });

const columns = computed(() => [
	{ key: 'title', label: __('Menu') },
	{ key: 'audience', label: __('For') },
	{ key: 'status', label: __('Status') },
	{ key: 'actions', label: __('Actions'), align: 'right' as const, srOnly: true },
]);

const titleOf = (menu: CustomMenu) => htmlToText(menu.title.rendered) || __('(No title)');

async function create(): Promise<void> {
	try {
		const menu = await save.mutateAsync({ data: { title: __('New menu'), status: 'draft', meta: { menu_items: [], menu_settings: { applies_to_everyone: false } } } });

		router.push(`/menu/${menu.id}`);
	} catch {
		// The mutation already said what went wrong.
	}
}

async function askThenDelete(menu: CustomMenu): Promise<void> {
	const confirmed = await confirm({
		title: __('Delete this menu?'),
		message: __('The people it applied to go back to the menu WordPress builds.'),
		confirmLabel: __('Delete'),
		danger: true,
	});

	if (confirmed) {
		remove.mutate(menu.id);
	}
}

function onAction(menu: CustomMenu, action: string): void {
	if (action === 'edit') {
		router.push(`/menu/${menu.id}`);
	} else if (action === 'delete') {
		askThenDelete(menu);
	}
}
</script>

<template>
	<PageHeader :title="__('Admin menus')" :description="__('A menu replaces the one WordPress builds, for the people it is meant for.')">
		<template #actions>
			<Button variant="outline" icon="refresh-cw" :loading="flushCache.isLoading.value" class="fd:w-full fd:sm:w-auto" @click="flushCache.mutate()">{{ __('Apply to everyone now') }}</Button>
			<Button icon="plus" :loading="save.isLoading.value" class="fd:w-full fd:sm:w-auto" @click="create">{{ __('Add menu') }}</Button>
		</template>
	</PageHeader>

	<Card flush class="fd:mt-6 fd:@container">
		<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3 fd:border-b fd:border-ui-border fd:p-4">
			<SearchBox :model-value="filters.search" :label="__('Search menus')" class="fd:w-full fd:sm:w-64" @update:model-value="(search: string) => setFilters({ search, page: 1 })" />
		</div>

		<Table :columns="columns" :rows="rows" row-key="id" :loading="list.isPending.value" :error="list.error.value" :caption="__('Admin menus')">
			<template #cell-title="{ row }">
				<div class="fd:min-w-0 fd:text-left">
					<Link :to="`/menu/${row.id}`" class="fd:font-medium">{{ titleOf(row) }}</Link>
					<p class="fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ sprintf(__('%d item(s)'), row.meta?.menu_items?.length ?? 0) }}</p>
				</div>
			</template>
			<template #cell-audience="{ row }">{{ describeAudience(row.meta?.menu_settings) }}</template>
			<template #cell-status="{ row }">
				<Badge :tone="row.status === 'publish' ? 'success' : 'neutral'">{{ row.status === 'publish' ? __('In use') : __('Draft') }}</Badge>
			</template>
			<template #cell-actions="{ row }">
				<Dropdown
					:label="sprintf(__('Actions for %s'), titleOf(row))"
					:items="[
						{ id: 'edit', label: __('Edit'), icon: 'edit' },
						{ id: 'separator', label: '', separator: true },
						{ id: 'delete', label: __('Delete'), icon: 'trash', danger: true },
					]"
					@select="(action: string) => onAction(row, action)"
				/>
			</template>
			<template #empty>
				<EmptyState
					icon="menu"
					:title="filters.search ? __('No menu matches that') : __('No menus yet')"
					:description="__('Build one to change what the admin menu looks like for some or all of the people here.')"
				/>
			</template>
		</Table>

		<div v-if="totalPages > 1" class="fd:border-t fd:border-ui-border fd:p-4">
			<Pagination v-model="page" :total-pages="totalPages" />
		</div>
	</Card>
</template>
