<script setup lang="ts">
import { computed } from 'vue';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import Icon from '@/ui/icons/Icon.vue';
import CardState from './CardState.vue';
import StatRow from './StatRow.vue';
import { compactNumber, shortDate, useCardQuery, useRange } from './shared';

/** The posts written in the period, with how many are out, drafted and queued. */
const props = defineProps<{ dateRange?: [Date, Date] }>();

type Post = { id: number; title: { rendered: string }; status: string; date: string; link: string; comment_count?: number; _embedded?: { author?: { name: string }[] } };

const range = useRange(() => props.dateRange);
const posts = useCardQuery<Post[]>(
	() => ['posts', range.value.fromIso, range.value.toIso],
	'wp/v2/posts',
	() => ({ per_page: 10, orderby: 'date', order: 'desc', after: range.value.from.toISOString(), before: range.value.to.toISOString(), status: 'publish,draft,future', _embed: 1 }),
);

const labels: Record<string, string> = { publish: __('Published'), draft: __('Draft'), future: __('Scheduled') };
const colors: Record<string, string> = { publish: 'fd:text-ui-success', draft: 'fd:text-ui-warning', future: 'fd:text-ui-primary' };

const list = computed(() => posts.data.value ?? []);
const count = (status: string) => list.value.filter((post) => post.status === status).length;
const stats = computed(() => [
	{ label: labels.publish!, value: String(count('publish')), icon: 'check-circle' },
	{ label: labels.draft!, value: String(count('draft')), icon: 'edit' },
	{ label: labels.future!, value: String(count('future')), icon: 'calendar' },
]);
</script>

<template>
	<CardState v-if="posts.isLoading.value" state="loading" />
	<CardState v-else-if="posts.error.value" state="error" />
	<div v-else>
		<StatRow :stats="stats" />
		<CardState v-if="!list.length" state="empty" icon="file" :message="__('No posts in this period.')" />
		<ul v-else class="fd:grid fd:gap-1">
			<li v-for="post in list" :key="post.id" class="fd:group fd:flex fd:min-w-0 fd:items-center fd:gap-3 fd:rounded-xl fd:p-3 fd:transition-colors fd:hover:bg-gray-50 fd:dark:hover:bg-white/5">
				<div class="fd:min-w-0 fd:flex-1">
					<a :href="post.link" target="_blank" rel="noopener noreferrer" class="fd:block fd:truncate fd:text-theme-sm fd:font-medium fd:text-gray-900 fd:group-hover:text-ui-primary fd:dark:text-gray-100">
						{{ htmlToText(post.title.rendered) || __('(no title)') }}
					</a>
					<p class="fd:mt-1 fd:text-theme-xs fd:text-gray-500 fd:dark:text-gray-400">{{ post._embedded?.author?.[0]?.name || __('Unknown author') }} · {{ shortDate(post.date) }}</p>
				</div>
				<span v-if="post.comment_count" class="fd:flex fd:shrink-0 fd:items-center fd:gap-1 fd:text-theme-xs fd:text-gray-500 fd:dark:text-gray-400">
					<Icon icon="message" :size="14" />{{ compactNumber(post.comment_count) }}
				</span>
				<span :class="['fd:shrink-0 fd:text-theme-xs fd:font-medium', colors[post.status] ?? 'fd:text-ui-muted']">{{ labels[post.status] ?? post.status }}</span>
			</li>
		</ul>
	</div>
</template>
