<script setup lang="ts">
import { computed } from 'vue';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import Avatar from '@/ui/Avatar.vue';
import Button from '@/ui/Button.vue';
import EmptyState from '@/ui/EmptyState.vue';
import PostRowMenu, { type RowAction } from './PostRowMenu.vue';
import PostStatusMenu from './PostStatusMenu.vue';
import { titleOf } from './postsData';
import type { PostRow, PostStatus, PostTerm } from './types';

/**
 * One post next to the list in the reading layout: its details, the fields that can be changed from
 * here, and the page itself.
 */
const props = defineProps<{ post: PostRow | null; statuses: PostStatus[] }>();

defineEmits<{ status: [status: string]; action: [action: RowAction] }>();

const title = computed(() => (props.post ? titleOf(props.post) : ''));
const terms = (key: 'categories' | 'tags') => (props.post?.[key] as PostTerm[] | undefined) ?? [];
</script>

<template>
	<div v-if="!post" class="flex h-full items-center justify-center p-6">
		<EmptyState icon="file-detail" :title="__('Item details')" :description="__('Choose an item from the list to see it and change its properties.')" />
	</div>

	<article v-else class="h-full overflow-y-auto p-6" :aria-label="title">
		<img v-if="post.title?.image_url" :src="post.title.image_url" alt="" class="mb-6 max-h-96 w-full rounded-xl bg-ui-surface-muted object-cover" />

		<div class="mb-4 flex items-start justify-between gap-4">
			<h2 class="flex-1 text-theme-xl font-semibold text-ui-text">{{ title }}</h2>
			<PostRowMenu :post="post" @select="(action) => $emit('action', action)" />
		</div>

		<p class="mb-6 text-theme-sm text-ui-muted">{{ htmlToText(String(post.date ?? '')) }}</p>

		<div class="mb-6 flex items-center gap-2 border-b border-ui-border pb-6">
			<Button v-if="post.is_editable" :href="post.edit_url" icon="edit" size="sm">{{ __('Edit') }}</Button>
			<Button :href="post.view_url" target="_blank" variant="outline" icon="eye" size="sm">{{ __('View') }}</Button>
		</div>

		<dl class="flex flex-col gap-6">
			<div v-if="post.status">
				<dt class="mb-2 text-theme-xs font-semibold uppercase tracking-wide text-ui-muted">{{ __('Status') }}</dt>
				<dd><PostStatusMenu :post="post" :statuses="statuses" @change="(status) => $emit('status', status)" /></dd>
			</div>
			<div v-if="post.author">
				<dt class="mb-2 text-theme-xs font-semibold uppercase tracking-wide text-ui-muted">{{ __('Author') }}</dt>
				<dd class="flex items-center gap-2 text-theme-sm text-ui-text">
					<Avatar :src="post.author.avatar_url" :name="post.author.name" :size="24" />
					{{ post.author.name ? htmlToText(post.author.name) : __('Unknown author') }}
				</dd>
			</div>
			<div v-for="key in (['categories', 'tags'] as const)" v-show="terms(key).length" :key="key">
				<dt class="mb-2 text-theme-xs font-semibold uppercase tracking-wide text-ui-muted">{{ key === 'categories' ? __('Categories') : __('Tags') }}</dt>
				<dd class="flex flex-wrap gap-1.5">
					<a v-for="term in terms(key)" :key="term.id" :href="term.url" class="rounded-lg border border-ui-border px-2 py-1 text-theme-xs font-medium text-ui-primary hover:bg-ui-surface-muted">{{ htmlToText(term.title) }}</a>
				</dd>
			</div>
			<div>
				<dt class="mb-2 text-theme-xs font-semibold uppercase tracking-wide text-ui-muted">{{ __('URL') }}</dt>
				<dd><a :href="post.view_url" target="_blank" rel="noopener" class="break-all text-theme-sm text-ui-primary hover:underline">{{ post.view_url }}</a></dd>
			</div>
		</dl>

		<section class="mt-8 border-t border-ui-border pt-8">
			<h3 class="mb-2 text-theme-xs font-semibold uppercase tracking-wide text-ui-muted">{{ __('Preview') }}</h3>
			<div class="overflow-hidden rounded-xl border border-ui-border bg-ui-surface-muted">
				<iframe :src="post.view_url" :title="title" loading="lazy" class="h-[600px] w-full border-0" />
			</div>
		</section>
	</article>
</template>
