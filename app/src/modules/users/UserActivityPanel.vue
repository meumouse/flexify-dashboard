<script setup lang="ts">
import { useQuery } from '@pinia/colada';
import { computed } from 'vue';
import { useApi } from '@/core/api';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import { lookOf, subjectOf, type Activity } from '@/modules/activity/activity';
import { useSessionStore } from '@/stores/session';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Icon from '@/ui/icons/Icon.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { formatDateTime } from './users';

/** The last things a user did on the site, from the activity log — when the log is on. */

const props = defineProps<{ userId: number }>();

const session = useSessionStore();
const { panel } = useApi();
const enabled = session.settings.enable_activity_logger === true;

const activity = useQuery({
	key: () => ['user-activity', props.userId],
	enabled: () => enabled,
	query: ({ signal }) => panel.request<Activity[]>('GET', `activity-log?user_id=${props.userId}&per_page=10&orderby=created_at&order=DESC`, undefined, { signal }),
});

const entries = computed(() => (Array.isArray(activity.data.value) ? activity.data.value : []));
</script>

<template>
	<Card v-if="!enabled">
		<EmptyState icon="history" :title="__('The activity log is turned off, so there is nothing to show here.')" />
	</Card>
	<Card v-else-if="activity.isPending.value">
		<Skeleton :lines="5" />
	</Card>
	<Card v-else-if="!entries.length">
		<EmptyState icon="history" :title="__('Nothing recorded for this user yet.')" />
	</Card>
	<Card v-else :title="__('Recent activity')">
		<ul class="flex flex-col gap-1">
			<li v-for="entry in entries" :key="entry.id" class="flex items-start gap-3 rounded-xl p-3">
				<Icon :icon="lookOf(entry.action).icon" :class="['mt-0.5', lookOf(entry.action).tone]" />
				<div class="min-w-0 flex-1">
					<p class="truncate text-theme-sm text-ui-text">{{ htmlToText(subjectOf(entry)) }}</p>
					<p class="text-theme-xs text-ui-muted">{{ entry.action }} · {{ formatDateTime(entry.created_at) }}</p>
				</div>
			</li>
		</ul>
	</Card>
</template>
