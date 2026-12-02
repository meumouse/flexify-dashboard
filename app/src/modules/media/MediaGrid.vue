<script setup lang="ts">
import { __, sprintf } from '@/core/i18n';
import Checkbox from '@/ui/Checkbox.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Icon from '@/ui/icons/Icon.vue';
import { fileNameOf, formatBytes, iconFor, isImage, nameOf, thumbnailOf, type MediaItem } from './media';

/**
 * The library as tiles or as rows. Both show the same things; a tile leads with the file and a row
 * with its name, which is what each way of looking is for. Opening a file is a link to its route;
 * the box that picks it sits beside the link, never inside it.
 */
defineProps<{
	items: MediaItem[];
	view: 'grid' | 'list';
	selected: number[];
	loading: boolean;
}>();

defineEmits<{ select: [id: number, value: boolean] }>();
</script>

<template>
	<div v-if="loading && !items.length" :class="view === 'grid' ? 'grid grid-cols-2 gap-3 @md:grid-cols-3 @3xl:grid-cols-5 @6xl:grid-cols-6' : 'flex flex-col gap-2'">
		<Skeleton v-for="index in 12" :key="index" :height="view === 'grid' ? '10rem' : '4rem'" rounded="card" />
	</div>

	<EmptyState v-else-if="!items.length" icon="images" :title="__('Nothing in the library matches this.')" />

	<ul v-else-if="view === 'list'" class="defer-offscreen flex flex-col gap-1 [--fd-defer-size:4rem]" data-fd-component="media-list">
		<li v-for="item in items" :key="item.id" :class="['flex items-center gap-3 rounded-xl p-2', selected.includes(item.id) ? 'bg-ui-primary/10' : 'hover:bg-ui-surface-muted']">
			<Checkbox :model-value="selected.includes(item.id)" class="max-sm:min-h-11 max-sm:items-center" @update:model-value="(value: boolean) => $emit('select', item.id, value)">
				<span class="sr-only">{{ sprintf(__('Select %s'), nameOf(item)) }}</span>
			</Checkbox>
			<RouterLink :to="`/file/${item.id}`" class="flex min-w-0 flex-1 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-ui-primary">
				<span class="size-12 shrink-0 overflow-hidden rounded-lg bg-ui-surface-muted">
					<img v-if="isImage(item)" :src="thumbnailOf(item)" alt="" loading="lazy" class="size-full object-cover" />
					<span v-else class="flex size-full items-center justify-center text-ui-muted"><Icon :icon="iconFor(item.mime_type)" :size="22" /></span>
				</span>
				<span class="min-w-0 flex-1">
					<span class="block truncate text-theme-sm font-medium text-ui-text">{{ nameOf(item) }}</span>
					<span class="block truncate text-theme-xs text-ui-muted">{{ fileNameOf(item) }}</span>
				</span>
				<span class="hidden shrink-0 text-theme-xs text-ui-muted sm:block">{{ item.mime_type }}</span>
				<span class="shrink-0 text-theme-xs text-ui-muted">{{ formatBytes(item.media_details?.filesize ?? 0) }}</span>
			</RouterLink>
		</li>
	</ul>

	<ul v-else class="defer-offscreen grid grid-cols-2 gap-3 [--fd-defer-size:11rem] @md:grid-cols-3 @3xl:grid-cols-5 @6xl:grid-cols-6" data-fd-component="media-grid">
		<li
			v-for="item in items"
			:key="item.id"
			:class="['group relative overflow-hidden rounded-xl border bg-ui-surface', selected.includes(item.id) ? 'border-ui-primary ring-2 ring-ui-primary/30' : 'border-ui-border']"
		>
			<RouterLink :to="`/file/${item.id}`" class="block focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-primary">
				<span class="block aspect-square bg-ui-surface-muted">
					<img v-if="isImage(item)" :src="thumbnailOf(item)" :alt="item.alt_text" loading="lazy" class="size-full object-cover" />
					<span v-else class="flex size-full items-center justify-center text-ui-muted"><Icon :icon="iconFor(item.mime_type)" :size="32" /></span>
				</span>
				<span class="block p-2">
					<span class="block truncate text-theme-xs font-medium text-ui-text">{{ nameOf(item) }}</span>
					<span class="block truncate text-theme-xs text-ui-muted">{{ formatBytes(item.media_details?.filesize ?? 0) }}</span>
				</span>
			</RouterLink>
			<!-- With a mouse the box shows on hover; a touch screen has no hover, so it always shows there. -->
			<span
				:class="[
					'absolute start-1 top-1 flex size-11 items-center justify-center rounded-lg bg-ui-surface/90 transition-opacity',
					selected.includes(item.id) ? '' : '[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-within:opacity-100',
				]"
			>
				<Checkbox :model-value="selected.includes(item.id)" @update:model-value="(value: boolean) => $emit('select', item.id, value)">
					<span class="sr-only">{{ sprintf(__('Select %s'), nameOf(item)) }}</span>
				</Checkbox>
			</span>
		</li>
	</ul>
</template>
