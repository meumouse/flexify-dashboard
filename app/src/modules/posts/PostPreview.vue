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
	<div v-if="!post" class="fd:flex fd:h-full fd:items-center fd:justify-center fd:p-6">
		<EmptyState icon="file-detail" :title="__('Item details')" :description="__('Choose an item from the list to see it and change its properties.')" />
	</div>

	<article v-else class="fd:h-full fd:relative fd:overflow-y-auto fd:p-6" :aria-label="title">
		<img v-if="post.title?.image_url" :src="post.title.image_url" alt="" class="fd:mb-6 fd:max-h-96 fd:w-full fd:rounded-xl fd:bg-ui-surface-muted fd:object-cover" />

		<div class="fd:mb-4 fd:flex fd:items-start fd:justify-between fd:gap-4">
			<h2 class="fd:flex-1 fd:text-theme-xl fd:font-semibold fd:text-ui-text">{{ title }}</h2>
			<PostRowMenu :post="post" @select="(action) => $emit('action', action)" />
		</div>

		<p class="fd:mb-6 fd:text-theme-sm fd:text-ui-muted">{{ htmlToText(String(post.date ?? '')) }}</p>

		<div class="fd:mb-6 fd:flex fd:items-center fd:gap-2 fd:border-b fd:border-ui-border fd:pb-6">
			<Button v-if="post.is_editable" :href="post.edit_url" icon="edit" size="sm">{{ __('Edit') }}</Button>
			<Button :href="post.view_url" target="_blank" variant="outline" icon="eye" size="sm">{{ __('View') }}</Button>
		</div>

		<dl class="fd:flex fd:flex-col fd:gap-6">
			<div v-if="post.status">
				<dt class="fd:mb-2 fd:text-theme-xs fd:font-semibold fd:uppercase fd:tracking-wide fd:text-ui-muted">{{ __('Status') }}</dt>
				<dd><PostStatusMenu :post="post" :statuses="statuses" @change="(status) => $emit('status', status)" /></dd>
			</div>
			<div v-if="post.author">
				<dt class="fd:mb-2 fd:text-theme-xs fd:font-semibold fd:uppercase fd:tracking-wide fd:text-ui-muted">{{ __('Author') }}</dt>
				<dd class="fd:flex fd:items-center fd:gap-2 fd:text-theme-sm fd:text-ui-text">
					<Avatar :src="post.author.avatar_url" :name="post.author.name" :size="24" />
					{{ post.author.name ? htmlToText(post.author.name) : __('Unknown author') }}
				</dd>
			</div>
			<div v-for="key in (['categories', 'tags'] as const)" v-show="terms(key).length" :key="key">
				<dt class="fd:mb-2 fd:text-theme-xs fd:font-semibold fd:uppercase fd:tracking-wide fd:text-ui-muted">{{ key === 'categories' ? __('Categories') : __('Tags') }}</dt>
				<dd class="fd:flex fd:flex-wrap fd:gap-1.5">
					<a v-for="term in terms(key)" :key="term.id" :href="term.url" class="fd:rounded-lg fd:border fd:border-ui-border fd:px-2 fd:py-1 fd:text-theme-xs fd:font-medium fd:text-ui-primary fd:hover:bg-ui-surface-muted">{{ htmlToText(term.title) }}</a>
				</dd>
			</div>
			<div>
				<dt class="fd:mb-2 fd:text-theme-xs fd:font-semibold fd:uppercase fd:tracking-wide fd:text-ui-muted">{{ __('URL') }}</dt>
				<dd><a :href="post.view_url" target="_blank" rel="noopener" class="fd:break-all fd:text-theme-sm fd:text-ui-primary fd:hover:underline">{{ post.view_url }}</a></dd>
			</div>
		</dl>

		<section class="fd:mt-8 fd:border-t fd:border-ui-border fd:pt-8">
			<h3 class="fd:mb-2 fd:text-theme-xs fd:font-semibold fd:uppercase fd:tracking-wide fd:text-ui-muted">{{ __('Preview') }}</h3>
			<div class="fd:overflow-hidden fd:rounded-xl fd:border fd:border-ui-border fd:bg-ui-surface-muted">
				<iframe :src="post.view_url" :title="title" loading="lazy" class="fd:h-[600px] fd:w-full fd:border-0" />
			</div>
		</section>
	</article>
</template>
