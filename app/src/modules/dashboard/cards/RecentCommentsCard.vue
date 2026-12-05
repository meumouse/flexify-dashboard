<script setup lang="ts">
import { computed } from 'vue';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import CardState from './CardState.vue';
import { shortDate, useCardQuery, useRange } from './shared';

/** The latest approved comments of the period, with a link to each. */
const props = defineProps<{ dateRange?: [Date, Date] }>();

type Comment = { id: number; author_name: string; content: { rendered: string }; date: string; link: string };

const range = useRange(() => props.dateRange);
const comments = useCardQuery<Comment[]>(
	() => ['comments', range.value.fromIso, range.value.toIso],
	'wp/v2/comments',
	() => ({ context: 'edit', per_page: 10, orderby: 'date', order: 'desc', after: range.value.from.toISOString(), before: range.value.to.toISOString(), status: 'approve' }),
);

const list = computed(() => comments.data.value ?? []);
</script>

<template>
	<CardState v-if="comments.isLoading.value" state="loading" />
	<CardState v-else-if="comments.error.value" state="error" />
	<CardState v-else-if="!list.length" state="empty" icon="message" :message="__('No comments in this period.')" />
	<ul v-else class="fd:grid fd:gap-1">
		<li v-for="comment in list" :key="comment.id" class="fd:rounded-xl fd:p-3 fd:transition-colors fd:hover:bg-gray-50 fd:dark:hover:bg-white/5">
			<div class="fd:flex fd:items-center fd:justify-between fd:gap-3">
				<p class="fd:truncate fd:text-theme-sm fd:font-medium fd:text-gray-900 fd:dark:text-gray-100">{{ comment.author_name }}</p>
				<span class="fd:shrink-0 fd:text-theme-xs fd:text-gray-500 fd:dark:text-gray-400">{{ shortDate(comment.date) }}</span>
			</div>
			<p class="fd:mt-1 fd:line-clamp-2 fd:text-theme-xs fd:text-gray-600 fd:dark:text-gray-400">{{ htmlToText(comment.content.rendered) }}</p>
			<a :href="comment.link" target="_blank" rel="noopener noreferrer" class="fd:mt-1 fd:inline-block fd:text-theme-xs fd:font-medium fd:text-ui-primary fd:hover:underline">{{ __('View comment') }}</a>
		</li>
	</ul>
</template>
