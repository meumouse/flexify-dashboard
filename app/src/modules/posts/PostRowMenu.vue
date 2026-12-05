<script setup lang="ts">
import { computed } from 'vue';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import IconButton from '@/ui/IconButton.vue';
import { titleOf } from './postsData';
import type { PostRow } from './types';

/**
 * What can be done to one post. Below the actions the screen knows sit the ones the site's own plugins
 * added, which arrive already built as links. The screen runs the chosen action (`select`).
 */
const props = defineProps<{ post: PostRow }>();

export type RowAction = 'quick-edit' | 'revisions' | 'duplicate' | 'restore' | 'remove';

const emit = defineEmits<{ select: [action: RowAction] }>();

const ACTIONS: string[] = ['quick-edit', 'revisions', 'duplicate', 'restore', 'remove'];

/** Links navigate by themselves; the rest is the screen's to run. */
function onSelect(id: string): void {
	if (ACTIONS.includes(id)) {
		emit('select', id as RowAction);
	}
}

const inTrash = computed(() => props.post.single_status === 'trash');

const items = computed<DropdownItem[]>(() => {
	const { post } = props;
	const editable = post.is_editable;
	const extra = post.row_actions.map<DropdownItem>((action) => ({ id: `row-${action.key}`, label: htmlToText(action.text), href: action.url }));

	return [
		...(editable ? [{ id: 'edit', label: __('Edit'), icon: 'edit', href: post.edit_url }] : []),
		...(editable && !inTrash.value ? [{ id: 'quick-edit', label: __('Quick edit'), icon: 'bolt' }] : []),
		{ id: 'view', label: __('View'), icon: 'eye', href: post.view_url, newTab: true },
		...(editable && !inTrash.value ? [{ id: 'revisions', label: __('Revisions'), icon: 'history' }] : []),
		...(editable ? [{ id: 'duplicate', label: __('Duplicate'), icon: 'copy' }] : []),
		...(extra.length ? [{ id: 'separator-plugins', label: '', separator: true }, ...extra] : []),
		...(inTrash.value && editable ? [{ id: 'separator-restore', label: '', separator: true }, { id: 'restore', label: __('Restore'), icon: 'refresh-cw' }] : []),
		...(editable
			? [{ id: 'separator-remove', label: '', separator: true }, { id: 'remove', label: inTrash.value ? __('Delete permanently') : __('Move to the trash'), icon: 'trash', danger: true }]
			: []),
	];
});

const label = computed(() => sprintf(__('Actions for “%s”'), titleOf(props.post)));
</script>

<template>
	<Dropdown :items="items" :label="label" width="14rem" sheet @select="onSelect">
		<template #trigger="{ toggle, attrs }">
			<IconButton icon="dots-vertical" :label="label" size="sm" class="fd:max-sm:size-11" v-bind="attrs" @click="toggle" />
		</template>
	</Dropdown>
</template>
