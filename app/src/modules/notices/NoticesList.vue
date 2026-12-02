<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import { useConfirm } from '@/composables/useConfirm';
import { useRoles } from '@/modules/users/api';
import SearchBox from '@/modules/users/SearchBox.vue';
import { useRouteFilters } from '@/modules/users/useRouteFilters';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Icon from '@/ui/icons/Icon.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Pagination from '@/ui/Pagination.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import { useNoticeMutations, useNotices } from './api';
import { noticeTypes, roleSlugs, toneOf, type Notice } from './notices';

/**
 * The announcements this plugin shows inside wp-admin: what they say, who sees them, and whether they
 * are being shown at all.
 */

const DEFAULTS = { search: '', page: 1, per_page: 20 };

const confirm = useConfirm();
const { filters, setFilters } = useRouteFilters(DEFAULTS);
const notices = useNotices(filters);
const roles = useRoles();
const { remove } = useNoticeMutations();

const rows = computed(() => notices.data.value?.items ?? []);
const total = computed(() => notices.data.value?.total ?? 0);
const types = noticeTypes();
const typeOf = (notice: Notice) => types.find((type) => type.value === toneOf(notice.meta?.notice_type)) ?? types[0];
const roleName = (slug: string) => roles.data.value?.find((role) => role.slug === slug)?.name ?? slug;

const columns = computed<TableColumn[]>(() => [
	{ key: 'title', label: __('Notice') },
	{ key: 'roles', label: __('Shown to') },
	{ key: 'status', label: __('Status') },
	{ key: 'seen', label: __('Seen by'), hideOnMobile: true },
	{ key: 'actions', label: __('Actions'), srOnly: true, align: 'right' },
]);

const actions = (notice: Notice): DropdownItem[] => [
	{ id: 'edit', label: __('Edit'), icon: 'edit', to: `/notice/${notice.id}` },
	{ id: 'separator', label: '', separator: true },
	{ id: 'delete', label: __('Delete'), icon: 'trash', danger: true },
];

async function onAction(notice: Notice, id: string): Promise<void> {
	if (id !== 'delete') {
		return;
	}

	const confirmed = await confirm({ title: __('Delete this notice?'), message: __('It stops being shown and cannot be brought back.'), confirmLabel: __('Delete'), danger: true });

	if (confirmed) {
		remove.mutate(notice.id);
	}
}
</script>

<template>
	<PageHeader :title="__('Admin notices')" :description="sprintf(__('%s notice(s)'), String(total))">
		<template #actions>
			<Button icon="plus" to="/notice/new" class="max-sm:h-11">{{ __('Add notice') }}</Button>
		</template>
	</PageHeader>

	<Card flush class="mt-6">
		<div class="p-4">
			<SearchBox :model-value="filters.search" :label="__('Search notices')" class="w-full sm:max-w-xs" @update:model-value="(search: string) => setFilters({ search, page: 1 })" />
		</div>

		<div class="@container border-t border-ui-border">
			<Table :columns="columns" :rows="rows" row-key="id" :loading="notices.isPending.value" :error="notices.error.value" :caption="__('Admin notices')">
				<template #cell-title="{ row }">
					<RouterLink :to="`/notice/${row.id}`" class="flex min-h-11 min-w-0 items-start gap-3 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-ui-primary">
						<Icon :icon="typeOf(row).icon" :class="['mt-0.5 shrink-0', typeOf(row).tone]" :label="typeOf(row).label" />
						<span class="min-w-0">
							<span class="block truncate text-theme-sm font-medium text-ui-text">{{ htmlToText(row.title.rendered) || __('(No title)') }}</span>
							<span class="line-clamp-1 text-theme-xs text-ui-muted">{{ htmlToText(row.content.rendered) }}</span>
						</span>
					</RouterLink>
				</template>
				<template #cell-roles="{ row }">
					<span v-if="roleSlugs(row.meta?.roles).length" class="inline-flex flex-wrap justify-end gap-1.5 @3xl:justify-start">
						<Badge v-for="slug in roleSlugs(row.meta?.roles)" :key="slug" tone="info">{{ roleName(slug) }}</Badge>
					</span>
					<span v-else class="text-theme-sm text-ui-muted">{{ __('Everyone') }}</span>
				</template>
				<template #cell-status="{ row }">
					<Badge :tone="row.status === 'publish' ? 'success' : 'neutral'">{{ row.status === 'publish' ? __('Active') : __('Paused') }}</Badge>
				</template>
				<template #cell-seen="{ row }">{{ row.meta?.seen_by?.length ?? 0 }}</template>
				<template #cell-actions="{ row }">
					<span class="flex justify-end">
						<Dropdown :items="actions(row)" :label="sprintf(__('Actions for %s'), htmlToText(row.title.rendered) || __('(No title)'))" sheet @select="(id: string) => onAction(row, id)" />
					</span>
				</template>
				<template #empty>
					<EmptyState icon="megaphone" :title="__('No notices yet')" :description="__('A notice is a message shown to the people who use this site’s admin.')">
						<Button size="sm" icon="plus" to="/notice/new">{{ __('Add notice') }}</Button>
					</EmptyState>
				</template>
			</Table>
		</div>

		<template v-if="(notices.data.value?.totalPages ?? 1) > 1" #footer>
			<Pagination :model-value="filters.page" :total-pages="notices.data.value?.totalPages ?? 1" @update:model-value="(page: number) => setFilters({ page })" />
		</template>
	</Card>
</template>
