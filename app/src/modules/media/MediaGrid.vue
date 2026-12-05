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
	<div v-if="loading && !items.length" :class="view === 'grid' ? 'fd:grid fd:grid-cols-2 fd:gap-3 fd:@md:grid-cols-3 fd:@3xl:grid-cols-5 fd:@6xl:grid-cols-6' : 'fd:flex fd:flex-col fd:gap-2'">
		<Skeleton v-for="index in 12" :key="index" :height="view === 'grid' ? '10rem' : '4rem'" rounded="card" />
	</div>

	<EmptyState v-else-if="!items.length" icon="images" :title="__('Nothing in the library matches this.')" />

	<ul v-else-if="view === 'list'" class="fd:defer-offscreen fd:flex fd:flex-col fd:gap-1 fd:[--fd-defer-size:4rem]" data-fd-component="media-list">
		<li v-for="item in items" :key="item.id" :class="['fd:flex fd:items-center fd:gap-3 fd:rounded-xl fd:p-2', selected.includes(item.id) ? 'fd:bg-ui-primary/10' : 'fd:hover:bg-ui-surface-muted']">
			<Checkbox :model-value="selected.includes(item.id)" class="fd:max-sm:min-h-11 fd:max-sm:items-center" @update:model-value="(value: boolean) => $emit('select', item.id, value)">
				<span class="fd:sr-only">{{ sprintf(__('Select %s'), nameOf(item)) }}</span>
			</Checkbox>
			<RouterLink :to="`/file/${item.id}`" class="fd:flex fd:min-w-0 fd:flex-1 fd:items-center fd:gap-3 fd:rounded-lg fd:focus-visible:outline-2 fd:focus-visible:outline-ui-primary">
				<span class="fd:size-12 fd:shrink-0 fd:overflow-hidden fd:rounded-lg fd:bg-ui-surface-muted">
					<img v-if="isImage(item)" :src="thumbnailOf(item)" alt="" loading="lazy" class="fd:size-full fd:object-cover" />
					<span v-else class="fd:flex fd:size-full fd:items-center fd:justify-center fd:text-ui-muted"><Icon :icon="iconFor(item.mime_type)" :size="22" /></span>
				</span>
				<span class="fd:min-w-0 fd:flex-1">
					<span class="fd:block fd:truncate fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ nameOf(item) }}</span>
					<span class="fd:block fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ fileNameOf(item) }}</span>
				</span>
				<span class="fd:hidden fd:shrink-0 fd:text-theme-xs fd:text-ui-muted fd:sm:block">{{ item.mime_type }}</span>
				<span class="fd:shrink-0 fd:text-theme-xs fd:text-ui-muted">{{ formatBytes(item.media_details?.filesize ?? 0) }}</span>
			</RouterLink>
		</li>
	</ul>

	<ul v-else class="fd:defer-offscreen fd:grid fd:grid-cols-2 fd:gap-3 fd:[--fd-defer-size:11rem] fd:@md:grid-cols-3 fd:@3xl:grid-cols-5 fd:@6xl:grid-cols-6" data-fd-component="media-grid">
		<li
			v-for="item in items"
			:key="item.id"
			:class="['fd:group fd:relative fd:overflow-hidden fd:rounded-xl fd:border fd:bg-ui-surface', selected.includes(item.id) ? 'fd:border-ui-primary fd:ring-2 fd:ring-ui-primary/30' : 'fd:border-ui-border']"
		>
			<RouterLink :to="`/file/${item.id}`" class="fd:block fd:focus-visible:outline-2 fd:focus-visible:-outline-offset-2 fd:focus-visible:outline-ui-primary">
				<span class="fd:block fd:aspect-square fd:bg-ui-surface-muted">
					<img v-if="isImage(item)" :src="thumbnailOf(item)" :alt="item.alt_text" loading="lazy" class="fd:size-full fd:object-cover" />
					<span v-else class="fd:flex fd:size-full fd:items-center fd:justify-center fd:text-ui-muted"><Icon :icon="iconFor(item.mime_type)" :size="32" /></span>
				</span>
				<span class="fd:block fd:p-2">
					<span class="fd:block fd:truncate fd:text-theme-xs fd:font-medium fd:text-ui-text">{{ nameOf(item) }}</span>
					<span class="fd:block fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ formatBytes(item.media_details?.filesize ?? 0) }}</span>
				</span>
			</RouterLink>
			<!-- With a mouse the box shows on hover; a touch screen has no hover, so it always shows there. -->
			<span
				:class="[
					'fd:absolute fd:start-1 fd:top-1 fd:flex fd:size-11 fd:items-center fd:justify-center fd:rounded-lg fd:bg-ui-surface/90 fd:transition-opacity',
					selected.includes(item.id) ? '' : 'fd:[@media(hover:hover)]:opacity-0 fd:[@media(hover:hover)]:group-hover:opacity-100 fd:[@media(hover:hover)]:focus-within:opacity-100',
				]"
			>
				<Checkbox :model-value="selected.includes(item.id)" @update:model-value="(value: boolean) => $emit('select', item.id, value)">
					<span class="fd:sr-only">{{ sprintf(__('Select %s'), nameOf(item)) }}</span>
				</Checkbox>
			</span>
		</li>
	</ul>
</template>
