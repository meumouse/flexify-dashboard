<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { __ } from '@/core/i18n';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Skeleton from '@/ui/Skeleton.vue';
import ImageEditor from './ImageEditor.vue';
import { fileNameOf } from './media';
import { useMediaItem, useMediaMutations } from './queries';

/**
 * The image editor on its own route (`#/file/12/edit`), with the file loaded and the result put back
 * in its place: the edited image replaces the file, so every page that shows it shows the new one.
 */
const route = useRoute();
const router = useRouter();
const id = computed(() => Number(route.params.id) || 0);
const media = useMediaItem(id);
const { replace } = useMediaMutations();

const image = shallowRef<HTMLImageElement | null>(null);
const failed = ref(false);

watch(
	() => media.data.value?.source_url,
	(source, _previous, onCleanup) => {
		if (!source) {
			return;
		}

		const element = new Image();

		// The canvas refuses to give up its pixels once something from another origin is drawn on it,
		// so the file is asked for in a way that keeps it readable.
		element.crossOrigin = 'anonymous';
		element.onload = () => (image.value = element);
		element.onerror = () => (failed.value = true);
		element.src = source;

		onCleanup(() => {
			element.onload = null;
			element.onerror = null;
		});
	},
	{ immediate: true },
);

const back = () => router.push(`/file/${id.value}`);

async function save(blob: Blob): Promise<void> {
	const item = media.data.value;

	if (!item) {
		return;
	}

	await replace.mutateAsync({ id: item.id, file: new File([blob], fileNameOf(item), { type: blob.type }) }).catch(() => undefined);

	if (!replace.error.value) {
		await back();
	}
}
</script>

<template>
	<PageHeader :title="__('Edit image')" :description="media.data.value ? fileNameOf(media.data.value) : ''" back @back="back" />

	<Notice v-if="failed || media.error.value" tone="error" class="fd:mt-6">{{ __('This image could not be opened for editing.') }}</Notice>

	<div v-else-if="!image" class="fd:mt-6 fd:grid fd:gap-4">
		<Skeleton height="2.5rem" width="16rem" />
		<Skeleton height="24rem" rounded="card" />
	</div>

	<ImageEditor v-else class="fd:mt-6" :image="image" :saving="replace.isLoading.value" @cancel="back" @save="save" />
</template>
