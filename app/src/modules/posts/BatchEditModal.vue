<script setup lang="ts">
import { computed, ref } from 'vue';
import { useApi } from '@/core/api';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import Modal from '@/ui/Modal.vue';
import Select from '@/ui/Select.vue';
import ChoiceList from './ChoiceList.vue';
import { useAuthors, usePostMutations, useTerms } from './queries';
import type { PostRow, PostStatus } from './types';

/**
 * The same few fields on several posts at once. Only what is filled in is sent, so a batch edit never
 * clears a field by saying nothing about it.
 */
const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{ posts: PostRow[]; statuses: PostStatus[]; supportsCategories: boolean; supportsTags: boolean }>();

const emit = defineEmits<{ done: [] }>();

const { wp } = useApi();
const { bulk } = usePostMutations();
const authors = useAuthors(() => open.value);
const categories = useTerms('categories', () => open.value && props.supportsCategories);
const tags = useTerms('tags', () => open.value && props.supportsTags);

const status = ref('');
const author = ref('');
const chosenCategories = ref<number[]>([]);
const chosenTags = ref<number[]>([]);

const data = computed(() => {
	const fields: Record<string, unknown> = {};

	if (status.value) fields.status = status.value;
	if (author.value) fields.author = Number(author.value);
	if (chosenCategories.value.length) fields.categories = chosenCategories.value;
	if (chosenTags.value.length) fields.tags = chosenTags.value;

	return fields;
});

const hasChanges = computed(() => Object.keys(data.value).length > 0);
const statusOptions = computed(() => props.statuses.map((item) => ({ value: item.value, label: item.label })));

async function save(): Promise<void> {
	const fields = data.value;

	await bulk.mutateAsync({ posts: props.posts, action: (post) => wp.request('POST', `${post.rest_base}/${post.id}`, fields), message: __('Items updated') });
	status.value = '';
	author.value = '';
	chosenCategories.value = [];
	chosenTags.value = [];
	open.value = false;
	emit('done');
}
</script>

<template>
	<Modal v-model:open="open" :title="__('Edit items')" :description="sprintf(__('%d item(s) will be changed. Fields left empty stay as they are.'), posts.length)">
		<div class="fd:flex fd:flex-col fd:gap-4">
			<FormField v-if="statusOptions.length" :label="__('Status')"><Select v-model="status" :options="statusOptions" :placeholder="__('Leave unchanged')" /></FormField>
			<FormField :label="__('Author')"><Select v-model="author" :options="authors.data.value ?? []" :placeholder="__('Leave unchanged')" /></FormField>
			<FormField v-if="supportsCategories" group :label="__('Categories')" :hint="__('The chosen categories replace the current ones.')">
				<ChoiceList v-model="chosenCategories" :options="categories.data.value ?? []" :loading="categories.isPending.value" />
			</FormField>
			<FormField v-if="supportsTags" group :label="__('Tags')" :hint="__('The chosen tags replace the current ones.')">
				<ChoiceList v-model="chosenTags" :options="tags.data.value ?? []" :loading="tags.isPending.value" />
			</FormField>
		</div>

		<template #footer>
			<Button variant="outline" class="fd:max-sm:min-h-11" @click="open = false">{{ __('Cancel') }}</Button>
			<Button icon="save" class="fd:max-sm:min-h-11" :loading="bulk.isLoading.value" :disabled="!hasChanges" @click="save">{{ __('Save changes') }}</Button>
		</template>
	</Modal>
</template>
