<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import ChoiceList from '@/modules/posts/ChoiceList.vue';
import { useGoBack } from '@/composables/useRouteFilters';
import { useUnsavedChanges } from '@/composables/useUnsavedChanges';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import DescriptionList from '@/ui/DescriptionList.vue';
import FileUpload from '@/ui/FileUpload.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Textarea from '@/ui/Textarea.vue';
import { buttonClasses } from '@/ui/button';
import Icon from '@/ui/icons/Icon.vue';
import { draftOf, fileNameOf, formatBytes, iconFor, nameOf, type MediaDraft } from './media';
import { useMediaItem, useMediaMutations, useMediaTags, useMediaUsage } from './queries';

/**
 * One file: what it is, where it is used, and everything about it that can be changed, the file itself
 * included. On a phone it is the second level of a stack; back returns to the library as it was left.
 */
const route = useRoute();
const confirm = useConfirm();
const toasts = useToasts();
const goBack = useGoBack();

const id = computed(() => Number(route.params.id) || 0);
const media = useMediaItem(id);
const usage = useMediaUsage(id);
const tags = useMediaTags();
const { save, replace, bulk, remove, setTags } = useMediaMutations();

const draft = ref<MediaDraft | null>(null);
const size = ref('full');

const original = computed(() => (media.data.value ? draftOf(media.data.value) : null));
const changes = computed(() => {
	if (!draft.value || !original.value) {
		return {};
	}

	return Object.fromEntries((Object.keys(draft.value) as (keyof MediaDraft)[]).filter((key) => draft.value![key] !== original.value![key]).map((key) => [key, draft.value![key]]));
});
const dirty = computed(() => Object.keys(changes.value).length > 0);

watch(original, (value) => (draft.value = value ? { ...value } : null), { immediate: true });

useUnsavedChanges(dirty);

const item = computed(() => media.data.value);
const isImage = computed(() => item.value?.mime_type.startsWith('image/') ?? false);
const sizeOptions = computed(() => {
	const details = item.value?.media_details;

	return [
		{ value: 'full', label: sprintf(__('Full (%1$s × %2$s)'), String(details?.width ?? '?'), String(details?.height ?? '?')) },
		...Object.entries(details?.sizes ?? {}).map(([name, data]) => ({ value: name, label: `${name} (${data.width} × ${data.height})` })),
	];
});
const shown = computed(() => (size.value === 'full' ? item.value?.source_url : item.value?.media_details?.sizes?.[size.value]?.source_url) ?? item.value?.source_url ?? '');

const facts = computed(() => {
	const current = item.value;

	if (!current) {
		return [];
	}

	return [
		{ label: __('File name'), value: fileNameOf(current) },
		{ label: __('Type'), value: current.mime_type },
		{ label: __('Size'), value: formatBytes(current.media_details?.filesize ?? 0) },
		...(current.media_details?.width ? [{ label: __('Dimensions'), value: `${current.media_details.width} × ${current.media_details.height}` }] : []),
		{ label: __('Uploaded'), value: new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(current.date)) },
	];
});

const chosenTags = computed({
	get: () => (item.value?.media_tags ?? []).map((tag) => tag.id),
	set: (ids: number[]) => item.value && setTags.mutate({ id: item.value.id, tags: ids }),
});

const newTag = ref('');

function addTag(): void {
	const name = newTag.value.trim();

	if (item.value && name) {
		setTags.mutate({ id: item.value.id, tags: chosenTags.value, names: [name] });
		newTag.value = '';
	}
}

async function copy(value: string): Promise<void> {
	try {
		await navigator.clipboard.writeText(value);
		toasts.success(__('Copied to the clipboard'));
	} catch {
		toasts.error(__('The clipboard is not available here.'));
	}
}

async function askThenDelete(): Promise<void> {
	const current = item.value;

	if (!current) {
		return;
	}

	const confirmed = await confirm({
		title: __('Delete this file?'),
		message: __('The file will be deleted for good. The media library has no trash.'),
		confirmLabel: __('Delete permanently'),
		danger: true,
	});

	if (confirmed) {
		// What is being thrown away includes the draft: leaving must not ask about it again.
		draft.value = original.value ? { ...original.value } : null;
		await bulk.mutateAsync({ ids: [current.id], action: remove, message: __('File deleted') });
		goBack('/');
	}
}
</script>

<template>
	<PageHeader :title="item ? nameOf(item) : __('File')" back @back="goBack('/')">
		<template #actions>
			<Button v-if="item && isImage" variant="outline" icon="crop" :to="`/file/${item.id}/edit`" class="max-sm:min-h-11">{{ __('Edit image') }}</Button>
			<Button v-if="item" variant="outline" icon="trash" class="max-sm:min-h-11" @click="askThenDelete">{{ __('Delete') }}</Button>
			<Button v-if="item" icon="save" class="max-sm:min-h-11" :loading="save.isLoading.value" :disabled="!dirty" @click="save.mutate({ id: item.id, data: changes })">{{ __('Save changes') }}</Button>
		</template>
	</PageHeader>

	<div v-if="media.isPending.value && !media.error.value" class="mt-6 grid gap-6">
		<Skeleton height="2.5rem" width="16rem" />
		<Skeleton height="20rem" rounded="card" />
	</div>

	<Notice v-else-if="media.error.value || !item || !draft" tone="error" class="mt-6">{{ __('This file could not be loaded.') }}</Notice>

	<div v-else class="mt-6 grid gap-6 lg:grid-cols-3">
		<div class="flex min-w-0 flex-col gap-6 lg:col-span-2">
			<Card flush>
				<div class="flex min-h-60 items-center justify-center overflow-hidden rounded-t-2xl bg-ui-surface-muted p-4 md:min-h-80">
					<img v-if="isImage" :src="shown" :alt="item.alt_text" class="max-h-[32rem] max-w-full object-contain" />
					<video v-else-if="item.mime_type.startsWith('video/')" :src="item.source_url" controls class="max-h-[32rem] max-w-full" />
					<audio v-else-if="item.mime_type.startsWith('audio/')" :src="item.source_url" controls class="w-full" />
					<span v-else class="flex flex-col items-center gap-2 text-center text-ui-muted">
						<Icon :icon="iconFor(item.mime_type)" :size="40" />
						<span class="text-theme-sm">{{ fileNameOf(item) }}</span>
					</span>
				</div>

				<div class="flex flex-wrap items-center gap-3 p-4">
					<Select v-if="sizeOptions.length > 1" v-model="size" :options="sizeOptions" size="sm" :aria-label="__('Size')" class="w-full sm:w-64" />
					<Button variant="outline" size="sm" icon="link" class="max-sm:min-h-11" @click="copy(shown)">{{ __('Copy URL') }}</Button>
					<Button variant="outline" size="sm" icon="arrow-in-down-square-half" :href="item.source_url" target="_blank" class="max-sm:min-h-11">{{ __('Download') }}</Button>
					<FileUpload variant="bare" :label="__('Replace file')" :disabled="replace.isLoading.value" @select="(file: File) => replace.mutate({ id: item!.id, file })">
						<span :class="[buttonClasses('outline', 'sm'), 'max-sm:min-h-11']" aria-hidden="true"><Icon icon="repeat" :size="16" />{{ __('Replace file') }}</span>
					</FileUpload>
				</div>
			</Card>

			<Card :title="__('Details')">
				<div class="flex flex-col gap-4">
					<FormField :label="__('Title')"><Input v-model="draft.title" /></FormField>
					<FormField v-if="isImage" :label="__('Alternative text')" :hint="__('What the image shows, for people who cannot see it.')"><Input v-model="draft.alt_text" /></FormField>
					<FormField :label="__('Caption')"><Input v-model="draft.caption" /></FormField>
					<FormField :label="__('Description')"><Textarea v-model="draft.description" :rows="4" /></FormField>
				</div>
			</Card>
		</div>

		<div class="flex min-w-0 flex-col gap-6">
			<Card :title="__('File')">
				<DescriptionList :items="facts" />
			</Card>

			<Card :title="__('Tags')">
				<div class="flex flex-col gap-4">
					<FormField group :label="__('Tags of this file')">
						<ChoiceList v-model="chosenTags" :options="tags.data.value ?? []" :loading="tags.isPending.value" :empty="__('No tags yet.')" />
					</FormField>
					<form class="flex items-end gap-2" @submit.prevent="addTag">
						<FormField :label="__('New tag')" class="min-w-0 flex-1"><Input v-model="newTag" size="sm" /></FormField>
						<Button type="submit" variant="outline" size="sm" icon="plus" class="max-sm:min-h-11" :disabled="!newTag.trim()" :loading="setTags.isLoading.value">{{ __('Add') }}</Button>
					</form>
				</div>
			</Card>

			<Card :title="__('Used in')">
				<Skeleton v-if="usage.isPending.value" height="4rem" />
				<p v-else-if="!usage.data.value?.length" class="text-theme-sm text-ui-muted">{{ __('Nothing on the site uses this file.') }}</p>
				<ul v-else class="flex flex-col gap-2">
					<li v-for="place in usage.data.value" :key="place.id">
						<a :href="place.edit_link" class="text-theme-sm text-ui-primary hover:underline">{{ htmlToText(place.title) }}</a>
					</li>
				</ul>
			</Card>
		</div>
	</div>
</template>
