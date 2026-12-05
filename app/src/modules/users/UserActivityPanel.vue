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
		<ul class="fd:flex fd:flex-col fd:gap-1">
			<li v-for="entry in entries" :key="entry.id" class="fd:flex fd:items-start fd:gap-3 fd:rounded-xl fd:p-3">
				<Icon :icon="lookOf(entry.action).icon" :class="['fd:mt-0.5', lookOf(entry.action).tone]" />
				<div class="fd:min-w-0 fd:flex-1">
					<p class="fd:truncate fd:text-theme-sm fd:text-ui-text">{{ htmlToText(subjectOf(entry)) }}</p>
					<p class="fd:text-theme-xs fd:text-ui-muted">{{ entry.action }} · {{ formatDateTime(entry.created_at) }}</p>
				</div>
			</li>
		</ul>
	</Card>
</template>
