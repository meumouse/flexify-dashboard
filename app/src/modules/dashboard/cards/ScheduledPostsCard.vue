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
	<ul v-else class="fd:grid fd:gap-1">
		<li v-for="post in list" :key="post.id" class="fd:flex fd:min-w-0 fd:items-center fd:gap-3 fd:rounded-xl fd:p-3 fd:transition-colors fd:hover:bg-gray-50 fd:dark:hover:bg-white/5">
			<span class="fd:flex fd:size-9 fd:shrink-0 fd:items-center fd:justify-center fd:rounded-lg fd:bg-brand-50 fd:text-brand-600 fd:dark:bg-brand-500/15 fd:dark:text-brand-400">
				<Icon icon="calendar" :size="18" />
			</span>
			<div class="fd:min-w-0 fd:flex-1">
				<a :href="`${session.urls.admin}post.php?post=${post.id}&action=edit`" class="fd:block fd:truncate fd:text-theme-sm fd:font-medium fd:text-gray-900 fd:hover:text-ui-primary fd:dark:text-gray-100">
					{{ htmlToText(post.title.rendered) || __('(no title)') }}
				</a>
				<p class="fd:mt-0.5 fd:text-theme-xs fd:text-gray-500 fd:dark:text-gray-400">{{ when(post.date) }}</p>
			</div>
		</li>
	</ul>
</template>
