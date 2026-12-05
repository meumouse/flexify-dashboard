<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { __, sprintf } from '@/core/i18n';
import { htmlToText } from '@/core/html';
import { useListExtensions } from '@/composables/useListExtensions';
import { useToasts } from '@/composables/useToasts';
import { exportUsersToCSV } from '@/shared/exportUsersToCSV.js';
import { useSessionStore } from '@/stores/session';
import Avatar from '@/ui/Avatar.vue';
import Badge from '@/ui/Badge.vue';
import BulkActionsMenu from '@/ui/BulkActionsMenu.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import ExtensionCell from '@/ui/ExtensionCell.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Pagination from '@/ui/Pagination.vue';
import Select from '@/ui/Select.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import BulkEditUsersModal from './BulkEditUsersModal.vue';
import CreateUserModal from './CreateUserModal.vue';
import DeleteUsersModal from './DeleteUsersModal.vue';
import FilterChips from '@/ui/FilterChips.vue';
import ImportUsersModal from './ImportUsersModal.vue';
import SearchBox from '@/ui/SearchBox.vue';
import { useRoles, useUserList, useUserMutations, type User } from './api';
import { useRouteFilters } from '@/composables/useRouteFilters';
import { exportRow, formatDate } from './users';

/**
 * The users screen: who has an account, what they can do, and adding, changing or removing them
 * one at a time or together. On a phone each user is a card, and a tap opens their page on top of
 * the list (the back gesture returns to it).
 */

const DEFAULTS = { role: 'all', search: '', page: 1, per_page: 25, orderby: 'name', order: 'asc' };

const router = useRouter();
const toasts = useToasts();
const session = useSessionStore();
const { filters, setFilters } = useRouteFilters(DEFAULTS);
const users = useUserList(filters);
const roles = useRoles();
const { refresh } = useUserMutations();

const selected = ref<number[]>([]);
const route = useRoute();

/** The dialog is a route (`#/new`), so WordPress's own "Add user" link can open it. */
const createOpen = computed({
	get: () => route.name === 'new',
	set: (value: boolean) => void router.push({ name: value ? 'new' : 'list', query: route.query }),
});
const bulkOpen = ref(false);
const deleteOpen = ref(false);
const importOpen = ref(false);
/** Who the delete dialog is about: the selection, or the one row whose menu asked. */
const deleting = ref<number[]>([]);

const rows = computed(() => users.data.value?.items ?? []);
const total = computed(() => users.data.value?.total ?? 0);
const roleList = computed(() => roles.data.value ?? []);

// What other plugins add to WordPress's list of users.
const extensions = useListExtensions({ list: 'users' }, () => rows.value.map((user) => user.id), {
	onDone: () => {
		selected.value = [];
		refresh();
	},
});
const roleName = (slug: string) => roleList.value.find((role) => role.slug === slug)?.name ?? slug;
const filtered = computed(() => filters.value.search !== '' || filters.value.role !== 'all');

/** Any change to the filters goes back to the first page and forgets the selection. */
function apply(patch: Partial<typeof DEFAULTS>): void {
	selected.value = [];
	setFilters({ ...patch, page: patch.page ?? 1 });
}

const roleOptions = computed(() => [{ value: 'all', label: __('All roles') }, ...roleList.value.map((role) => ({ value: role.slug, label: role.name }))]);

const sortOptions = [
	{ value: 'name:asc', label: __('Name, A to Z') },
	{ value: 'name:desc', label: __('Name, Z to A') },
	{ value: 'email:asc', label: __('Email') },
	{ value: 'registered_date:desc', label: __('Newest first') },
	{ value: 'registered_date:asc', label: __('Oldest first') },
];

const sort = computed({
	get: () => `${filters.value.orderby}:${filters.value.order}`,
	set: (value: string) => {
		const [orderby, order] = value.split(':');

		apply({ orderby, order });
	},
});

const chips = computed(() =>
	filters.value.role !== 'all' ? [{ key: 'role', label: sprintf(__('Role: %s'), roleName(filters.value.role)), remove: () => apply({ role: 'all' }) }] : [],
);

const allSelected = computed({
	get: () => rows.value.length > 0 && rows.value.every((user) => selected.value.includes(user.id)),
	set: (checked: boolean) => (selected.value = checked ? rows.value.map((user) => user.id) : []),
});

function toggle(id: number, checked: boolean): void {
	selected.value = checked ? [...selected.value, id] : selected.value.filter((item) => item !== id);
}

const columns = computed<TableColumn[]>(() => [
	{ key: 'select', label: __('Select'), srOnly: true },
	{ key: 'name', label: __('User') },
	{ key: 'email', label: __('Email'), hideOnMobile: true },
	{ key: 'roles', label: __('Roles') },
	{ key: 'registered_date', label: __('Registered'), hideOnMobile: true },
	...extensions.columns.value.map<TableColumn>((column) => ({ key: column.slot, label: column.label })),
	{ key: 'actions', label: __('Actions'), srOnly: true, align: 'right' },
]);

const actions = (user: User): DropdownItem[] => [
	{ id: 'edit', label: __('Edit'), icon: 'edit', to: `/user/${user.id}` },
	{ id: 'view', label: __('View profile'), icon: 'eye', href: user.link, newTab: true },
	{ id: 'separator', label: '', separator: true },
	{ id: 'delete', label: __('Delete'), icon: 'trash', danger: true },
	...extensions.rowActions(user.id),
];

function onAction(user: User, id: string): void {
	if (id === 'delete') {
		askDelete([user.id]);
	}
}

function askDelete(ids: number[]): void {
	deleting.value = ids;
	deleteOpen.value = true;
}

/**
 * The page that is on screen is what is exported. Exporting a whole site's users would be a long
 * run of requests nobody asked for; the filters are what narrows it.
 */
function exportPage(): void {
	if (!rows.value.length) {
		toasts.error(__('There is nothing to export.'));

		return;
	}

	exportUsersToCSV(rows.value.map(exportRow), [], `users-${new Date().toISOString().split('T')[0]}`);
	toasts.success(sprintf(__('%d user(s) exported'), rows.value.length));
}
</script>

<template>
	<PageHeader :title="__('Users')" :description="sprintf(__('%s user(s)'), String(total))">
		<template #actions>
			<Button v-if="session.can('manage_options')" variant="outline" icon="list" to="/fields" class="fd:max-sm:h-11">{{ __('Profile fields') }}</Button>
			<Button variant="outline" icon="arrow-out-up-square-half" class="fd:max-sm:h-11" @click="importOpen = true">{{ __('Import') }}</Button>
			<Button variant="outline" icon="arrow-in-down-square-half" class="fd:max-sm:h-11" @click="exportPage">{{ __('Export') }}</Button>
			<Button icon="user-plus" class="fd:max-sm:h-11" @click="createOpen = true">{{ __('Add user') }}</Button>
		</template>
	</PageHeader>

	<Card flush class="fd:mt-6">
		<div class="fd:flex fd:flex-col fd:gap-3 fd:p-4 fd:sm:flex-row fd:sm:flex-wrap fd:sm:items-center">
			<SearchBox :model-value="filters.search" :label="__('Search users')" class="fd:w-full fd:sm:max-w-xs" @update:model-value="(search: string) => apply({ search })" />
			<Select :model-value="filters.role" :options="roleOptions" :aria-label="__('Role')" class="fd:w-full fd:sm:w-48" @update:model-value="(role: string) => apply({ role })" />
			<Select v-model="sort" :options="sortOptions" :aria-label="__('Sort by')" class="fd:w-full fd:sm:w-52" />
		</div>

		<FilterChips :chips="chips" class="fd:px-4 fd:pb-3" @clear="apply({ role: 'all', search: '' })" />

		<div v-if="rows.length" class="fd:flex fd:flex-wrap fd:items-center fd:gap-3 fd:border-t fd:border-ui-border fd:px-4 fd:py-3">
			<Checkbox v-model="allSelected" :label="__('Select all on this page')" />
			<template v-if="selected.length">
				<span class="fd:text-theme-sm fd:text-ui-muted" aria-live="polite">{{ sprintf(__('%d selected'), selected.length) }}</span>
				<div class="fd:flex fd:gap-2 fd:sm:ms-auto">
					<Button variant="outline" size="sm" icon="edit" class="fd:max-sm:h-11" @click="bulkOpen = true">{{ __('Edit') }}</Button>
					<BulkActionsMenu :actions="extensions.bulkActions.value" :loading="extensions.isRunning.value" @select="extensions.run($event, selected)" />
					<Button variant="outline" size="sm" icon="trash" class="fd:text-ui-danger fd:max-sm:h-11" @click="askDelete(selected)">{{ __('Delete') }}</Button>
				</div>
			</template>
		</div>

		<div class="fd:@container fd:border-t fd:border-ui-border" :aria-busy="users.isLoading.value">
			<Table :columns="columns" :rows="rows" row-key="id" :loading="users.isPending.value" :error="users.error.value" :caption="__('Users')">
				<template #cell-select="{ row }">
					<Checkbox :model-value="selected.includes(row.id)" @update:model-value="(checked: boolean) => toggle(row.id, checked)">
						<span class="fd:sr-only">{{ sprintf(__('Select %s'), htmlToText(row.name)) }}</span>
					</Checkbox>
				</template>
				<template #cell-name="{ row }">
					<RouterLink :to="`/user/${row.id}`" class="fd:flex fd:min-h-11 fd:min-w-0 fd:items-center fd:gap-3 fd:rounded-lg fd:text-left fd:focus-visible:outline-2 fd:focus-visible:outline-ui-primary">
						<Avatar :src="row.avatar_urls?.['96']" :name="htmlToText(row.name)" :size="36" />
						<span class="fd:min-w-0">
							<span class="fd:block fd:truncate fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ htmlToText(row.name) }}</span>
							<span class="fd:block fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ row.slug }}</span>
						</span>
					</RouterLink>
				</template>
				<template #cell-email="{ row }">
					<span class="fd:break-all fd:text-theme-sm">{{ row.email }}</span>
				</template>
				<template #cell-roles="{ row }">
					<span v-if="row.roles.length" class="fd:inline-flex fd:flex-wrap fd:justify-end fd:gap-1.5 fd:@3xl:justify-start">
						<Badge v-for="role in row.roles" :key="role" tone="info">{{ roleName(role) }}</Badge>
					</span>
					<span v-else class="fd:text-ui-muted">—</span>
				</template>
				<template #cell-registered_date="{ row }">
					<span class="fd:whitespace-nowrap fd:text-theme-sm">{{ formatDate(row.registered_date) }}</span>
				</template>
				<template v-for="column in extensions.columns.value" #[`cell-${column.slot}`]="{ row }">
					<ExtensionCell :column="column.key" :html="extensions.cell(row.id, column.key)" :loading="extensions.isLoading.value" />
				</template>
				<template #cell-actions="{ row }">
					<span class="fd:flex fd:justify-end">
						<Dropdown :items="actions(row)" :label="sprintf(__('Actions for %s'), htmlToText(row.name))" sheet @select="(id: string) => onAction(row, id)" />
					</span>
				</template>
				<template #empty>
					<EmptyState icon="group" :title="__('No users here')" :description="__('People with an account on this site show up here.')">
						<Button v-if="filtered" variant="outline" size="sm" icon="x" @click="apply({ search: '', role: 'all' })">{{ __('Clear filters') }}</Button>
						<Button v-else size="sm" icon="user-plus" @click="createOpen = true">{{ __('Add user') }}</Button>
					</EmptyState>
				</template>
			</Table>
		</div>

		<template v-if="(users.data.value?.totalPages ?? 1) > 1" #footer>
			<Pagination :model-value="filters.page" :total-pages="users.data.value?.totalPages ?? 1" @update:model-value="(page: number) => setFilters({ page })" />
		</template>
	</Card>

	<CreateUserModal v-model:open="createOpen" :roles="roleList" @created="(user: User) => router.push(`/user/${user.id}`)" />
	<BulkEditUsersModal v-model:open="bulkOpen" :ids="selected" :roles="roleList" @done="selected = []" />
	<DeleteUsersModal v-model:open="deleteOpen" :ids="deleting" @done="selected = []" />
	<ImportUsersModal v-model:open="importOpen" :roles="roleList" @done="refresh" />
</template>
