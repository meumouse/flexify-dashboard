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
const colors: Record<string, string> = { publish: 'text-ui-success', draft: 'text-ui-warning', future: 'text-ui-primary' };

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
		<ul v-else class="grid gap-1">
			<li v-for="post in list" :key="post.id" class="group flex min-w-0 items-center gap-3 rounded-xl p-3 transition-colors hover:bg-gray-50 dark:hover:bg-white/5">
				<div class="min-w-0 flex-1">
					<a :href="post.link" target="_blank" rel="noopener noreferrer" class="block truncate text-theme-sm font-medium text-gray-900 group-hover:text-ui-primary dark:text-gray-100">
						{{ htmlToText(post.title.rendered) || __('(no title)') }}
					</a>
					<p class="mt-1 text-theme-xs text-gray-500 dark:text-gray-400">{{ post._embedded?.author?.[0]?.name || __('Unknown author') }} · {{ shortDate(post.date) }}</p>
				</div>
				<span v-if="post.comment_count" class="flex shrink-0 items-center gap-1 text-theme-xs text-gray-500 dark:text-gray-400">
					<Icon icon="message" :size="14" />{{ compactNumber(post.comment_count) }}
				</span>
				<span :class="['shrink-0 text-theme-xs font-medium', colors[post.status] ?? 'text-ui-muted']">{{ labels[post.status] ?? post.status }}</span>
			</li>
		</ul>
	</div>
</template>
