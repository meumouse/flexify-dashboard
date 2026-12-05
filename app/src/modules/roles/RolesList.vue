<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { __, sprintf } from '@/core/i18n';
import { useConfirm } from '@/composables/useConfirm';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import CreateRoleModal from './CreateRoleModal.vue';
import { useRoleList, useRoleMutations, type RoleSummary } from './api';

/** The roles of the site, and the way into what each one is allowed to do. */

const router = useRouter();
const confirm = useConfirm();
const roles = useRoleList();
const { remove } = useRoleMutations();
const createOpen = ref(false);

const columns = computed<TableColumn[]>(() => [
	{ key: 'name', label: __('Role') },
	{ key: 'user_count', label: __('People') },
	{ key: 'capability_count', label: __('Capabilities') },
	{ key: 'is_default', label: __('Kind') },
	{ key: 'actions', label: __('Actions'), srOnly: true, align: 'right' },
]);

const actions = (role: RoleSummary): DropdownItem[] => [
	{ id: 'edit', label: __('Edit'), icon: 'edit', to: `/role/${role.slug}` },
	{ id: 'separator', label: '', separator: true },
	// WordPress's own roles and the administrator are what the site stands on.
	{ id: 'delete', label: __('Delete'), icon: 'trash', danger: true, disabled: role.is_default || role.slug === 'administrator' },
];

async function onAction(role: RoleSummary, id: string): Promise<void> {
	if (id !== 'delete') {
		return;
	}

	const confirmed = await confirm({
		title: __('Delete this role?'),
		message: role.user_count
			? sprintf(__('%1$d user(s) have the role %2$s. They keep their account but lose what the role allowed.'), role.user_count, role.name)
			: __('No one has this role, so nothing changes for anybody.'),
		confirmLabel: __('Delete'),
		danger: true,
	});

	if (confirmed) {
		remove.mutate(role.slug);
	}
}
</script>

<template>
	<PageHeader :title="__('Roles')" :description="__('What each kind of account on this site is allowed to do.')">
		<template #actions>
			<Button icon="plus" class="fd:max-sm:h-11" @click="createOpen = true">{{ __('Add role') }}</Button>
		</template>
	</PageHeader>

	<Card flush class="fd:mt-6">
		<div class="fd:@container">
			<Table :columns="columns" :rows="roles.data.value ?? []" row-key="slug" :loading="roles.isPending.value" :error="roles.error.value" :caption="__('Roles')">
				<template #cell-name="{ row }">
					<RouterLink :to="`/role/${row.slug}`" class="fd:flex fd:min-h-11 fd:min-w-0 fd:flex-col fd:justify-center fd:rounded-lg fd:text-left fd:focus-visible:outline-2 fd:focus-visible:outline-ui-primary">
						<span class="fd:truncate fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ row.name }}</span>
						<span class="fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ row.slug }}</span>
					</RouterLink>
				</template>
				<template #cell-user_count="{ row }">{{ row.user_count ?? 0 }}</template>
				<template #cell-capability_count="{ row }">{{ row.capability_count ?? 0 }}</template>
				<template #cell-is_default="{ row }">
					<Badge :tone="row.is_default ? 'info' : 'neutral'">{{ row.is_default ? __('From WordPress') : __('Added here') }}</Badge>
				</template>
				<template #cell-actions="{ row }">
					<span class="fd:flex fd:justify-end">
						<Dropdown :items="actions(row)" :label="sprintf(__('Actions for %s'), row.name)" sheet @select="(id: string) => onAction(row, id)" />
					</span>
				</template>
				<template #empty>
					<EmptyState icon="shield" :title="__('No roles')" :description="__('A role is a set of things an account may do.')" />
				</template>
			</Table>
		</div>
	</Card>

	<CreateRoleModal v-model:open="createOpen" @created="(slug: string) => router.push(`/role/${slug}`)" />
</template>
