<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { __ } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Modal from '@/ui/Modal.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { parentChoices } from '@/shared/wp/termTree';
import Switch from '@/ui/Switch.vue';
import { useAuthors, useParentCandidates, usePost, usePostMutations } from './queries';
import type { PostRow, PostStatus } from './types';

/**
 * The quick edit of wp-admin: the few fields of one post that are changed without opening the editor.
 * It reads the post in the edit context (the raw title, the slug), and sends only what changed.
 */
const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{
	post: PostRow | null;
	statuses: PostStatus[];
	/** The post type has levels (pages): the parent and the order can be changed here. */
	hierarchical?: boolean;
}>();

/** Every field as text, so one comparison finds what changed; `null` is a field this post type lacks. */
type Draft = { title: string; slug: string; status: string; author: string; sticky: string | null; parent: string | null; menu_order: string | null };

const NUMBERS: (keyof Draft)[] = ['author', 'parent', 'menu_order'];

const source = usePost(
	() => props.post?.rest_base ?? '',
	() => (open.value ? (props.post?.id ?? 0) : 0),
);
const authors = useAuthors(() => open.value);
const { update } = usePostMutations();

const original = computed<Draft | null>(() => {
	const data = source.data.value;

	if (!data || data.id !== props.post?.id) {
		return null;
	}

	return {
		title: data.title.raw ?? data.title.rendered,
		slug: data.slug,
		status: data.status,
		author: String(data.author),
		sticky: data.sticky === undefined ? null : data.sticky ? '1' : '',
		parent: props.hierarchical && data.parent !== undefined ? String(data.parent) : null,
		menu_order: props.hierarchical && data.menu_order !== undefined ? String(data.menu_order) : null,
	};
});

const draft = ref<Draft | null>(null);

watch(original, (value) => (draft.value = value ? { ...value } : null), { immediate: true });

const changes = computed(() => {
	if (!draft.value || !original.value) {
		return {};
	}

	const changed: Record<string, unknown> = {};

	(Object.keys(draft.value) as (keyof Draft)[]).forEach((key) => {
		const value = draft.value![key];

		if (value === null || value.trim() === original.value![key]) {
			return;
		}

		changed[key] = key === 'sticky' ? value === '1' : NUMBERS.includes(key) ? Number(value) || 0 : value.trim();
	});

	return changed;
});

const hasChanges = computed(() => Object.keys(changes.value).length > 0);
const statusOptions = computed(() => props.statuses.map((status) => ({ value: status.value, label: status.label })));

const candidates = useParentCandidates(
	() => props.post?.rest_base ?? '',
	() => open.value && props.hierarchical === true,
);

/** Every other item, in tree order, but this one and what sits under it. */
const parents = computed(() => [
	{ value: '0', label: __('None (top level)') },
	...parentChoices(
		(candidates.data.value ?? []).map((item) => ({ id: item.id, name: item.title.rendered || `#${item.id}`, slug: '', description: '', parent: item.parent, count: 0, link: '' })),
		props.post?.id ?? 0,
	),
]);

async function save(): Promise<void> {
	if (!props.post || !hasChanges.value) {
		return;
	}

	await update.mutateAsync({ post: props.post, data: changes.value, message: __('Item updated') }).catch(() => undefined);

	if (!update.error.value) {
		open.value = false;
	}
}
</script>

<template>
	<Modal v-model:open="open" :title="__('Quick edit')">
		<form id="fd-posts-quick-edit" class="fd:flex fd:flex-col fd:gap-4" @submit.prevent="save">
			<template v-if="draft">
				<FormField :label="__('Title')"><Input v-model="draft.title" autofocus /></FormField>
				<FormField :label="__('Slug')" :hint="__('The part of the address that names this item.')"><Input v-model="draft.slug" :spellcheck="false" autocapitalize="off" /></FormField>
				<FormField v-if="statusOptions.length" :label="__('Status')"><Select v-model="draft.status" :options="statusOptions" /></FormField>
				<FormField :label="__('Author')">
					<Select v-model="draft.author" :options="authors.data.value ?? []" :placeholder="authors.isPending.value ? __('Loading…') : __('Unknown author')" />
				</FormField>
				<FormField v-if="draft.parent !== null" :label="__('Parent')">
					<Select v-model="draft.parent" :options="parents" />
				</FormField>
				<FormField v-if="draft.menu_order !== null" :label="__('Order')" :hint="__('Items with the same parent are listed from the lowest number to the highest.')">
					<Input v-model="draft.menu_order" type="number" step="1" inputmode="numeric" />
				</FormField>
				<FormField v-if="draft.sticky !== null" :label="__('Stick to the top of the blog')" inline>
					<Switch :model-value="draft.sticky === '1'" @update:model-value="(value: boolean) => (draft!.sticky = value ? '1' : '')" />
				</FormField>
			</template>
			<template v-else-if="source.error.value">
				<p class="fd:text-theme-sm fd:text-ui-danger">{{ __('This item could not be loaded.') }}</p>
			</template>
			<template v-else>
				<Skeleton v-for="index in 4" :key="index" height="2.75rem" />
			</template>
		</form>

		<template #footer>
			<Button variant="outline" class="fd:max-sm:min-h-11" @click="open = false">{{ __('Cancel') }}</Button>
			<Button type="submit" form="fd-posts-quick-edit" icon="save" class="fd:max-sm:min-h-11" :loading="update.isLoading.value" :disabled="!hasChanges">{{ __('Save changes') }}</Button>
		</template>
	</Modal>
</template>
