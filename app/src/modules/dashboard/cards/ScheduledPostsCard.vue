<script setup lang="ts">
import { computed } from 'vue';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import { useSessionStore } from '@/stores/session';
import Icon from '@/ui/icons/Icon.vue';
import CardState from './CardState.vue';
import { shortDate, useCardQuery, useRange } from './shared';

/** What is queued to go out in the period, and how far away each one is. */
const props = defineProps<{ dateRange?: [Date, Date] }>();

type Post = { id: number; title: { rendered: string }; date: string };

const session = useSessionStore();
const range = useRange(() => props.dateRange);
const posts = useCardQuery<Post[]>(
	() => ['scheduled', range.value.fromIso, range.value.toIso],
	'wp/v2/posts',
	() => ({ status: 'future', after: `${range.value.fromIso}T00:00:00`, before: `${range.value.toIso}T23:59:59`, per_page: 100 }),
);

const list = computed(() => posts.data.value ?? []);

function when(date: string): string {
	const days = Math.ceil((new Date(date).getTime() - Date.now()) / 86_400_000);

	return days < 0 ? shortDate(date) : `${shortDate(date)} · ${days === 0 ? __('today') : sprintf(__('in %d day(s)'), days)}`;
}
</script>

<template>
	<CardState v-if="posts.isLoading.value" state="loading" />
	<CardState v-else-if="posts.error.value" state="error" />
	<CardState v-else-if="!list.length" state="empty" icon="calendar" :message="__('Nothing scheduled for this period.')" />
	<ul v-else class="grid gap-1">
		<li v-for="post in list" :key="post.id" class="flex min-w-0 items-center gap-3 rounded-xl p-3 transition-colors hover:bg-gray-50 dark:hover:bg-white/5">
			<span class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
				<Icon icon="calendar" :size="18" />
			</span>
			<div class="min-w-0 flex-1">
				<a :href="`${session.urls.admin}post.php?post=${post.id}&action=edit`" class="block truncate text-theme-sm font-medium text-gray-900 hover:text-ui-primary dark:text-gray-100">
					{{ htmlToText(post.title.rendered) || __('(no title)') }}
				</a>
				<p class="mt-0.5 text-theme-xs text-gray-500 dark:text-gray-400">{{ when(post.date) }}</p>
			</div>
		</li>
	</ul>
</template>
