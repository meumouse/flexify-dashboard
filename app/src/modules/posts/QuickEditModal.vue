<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { __ } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Modal from '@/ui/Modal.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { useAuthors, usePost, usePostMutations } from './queries';
import type { PostRow, PostStatus } from './types';

/**
 * The quick edit of wp-admin: the few fields of one post that are changed without opening the editor.
 * It reads the post in the edit context (the raw title, the slug), and sends only what changed.
 */
const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{ post: PostRow | null; statuses: PostStatus[] }>();

type Draft = { title: string; slug: string; status: string; author: string };

const source = usePost(
	() => props.post?.rest_base ?? '',
	() => (open.value ? (props.post?.id ?? 0) : 0),
);
const authors = useAuthors(() => open.value);
const { update } = usePostMutations();

const original = computed<Draft | null>(() => {
	const data = source.data.value;

	return data && data.id === props.post?.id ? { title: data.title.raw ?? data.title.rendered, slug: data.slug, status: data.status, author: String(data.author) } : null;
});

const draft = ref<Draft | null>(null);

watch(original, (value) => (draft.value = value ? { ...value } : null), { immediate: true });

const changes = computed(() => {
	if (!draft.value || !original.value) {
		return {};
	}

	const changed: Record<string, unknown> = {};

	(Object.keys(draft.value) as (keyof Draft)[]).forEach((key) => {
		if (draft.value![key].trim() !== original.value![key]) {
			changed[key] = key === 'author' ? Number(draft.value![key]) : draft.value![key].trim();
		}
	});

	return changed;
});

const hasChanges = computed(() => Object.keys(changes.value).length > 0);
const statusOptions = computed(() => props.statuses.map((status) => ({ value: status.value, label: status.label })));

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
		<form id="fd-posts-quick-edit" class="flex flex-col gap-4" @submit.prevent="save">
			<template v-if="draft">
				<FormField :label="__('Title')"><Input v-model="draft.title" autofocus /></FormField>
				<FormField :label="__('Slug')" :hint="__('The part of the address that names this item.')"><Input v-model="draft.slug" :spellcheck="false" autocapitalize="off" /></FormField>
				<FormField v-if="statusOptions.length" :label="__('Status')"><Select v-model="draft.status" :options="statusOptions" /></FormField>
				<FormField :label="__('Author')">
					<Select v-model="draft.author" :options="authors.data.value ?? []" :placeholder="authors.isPending.value ? __('Loading…') : __('Unknown author')" />
				</FormField>
			</template>
			<template v-else-if="source.error.value">
				<p class="text-theme-sm text-ui-danger">{{ __('This item could not be loaded.') }}</p>
			</template>
			<template v-else>
				<Skeleton v-for="index in 4" :key="index" height="2.75rem" />
			</template>
		</form>

		<template #footer>
			<Button variant="outline" class="max-sm:min-h-11" @click="open = false">{{ __('Cancel') }}</Button>
			<Button type="submit" form="fd-posts-quick-edit" icon="save" class="max-sm:min-h-11" :loading="update.isLoading.value" :disabled="!hasChanges">{{ __('Save changes') }}</Button>
		</template>
	</Modal>
</template>
