<script setup lang="ts">
import { computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import { formatDateTime } from '@/modules/users/users';
import { useSessionStore } from '@/stores/session';
import Avatar from '@/ui/Avatar.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import DescriptionList from '@/ui/DescriptionList.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Icon from '@/ui/icons/Icon.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { changesOf, lookOf, subjectOf, userName } from './activity';
import { useActivity } from './api';

/**
 * One entry of the log, including what changed — before on one side, after on the other (one under
 * the other on a phone). It sits on top of the list; back returns to it as it was.
 */

const route = useRoute();
const router = useRouter();
const session = useSessionStore();
const id = computed(() => Number(route.params.id) || null);
const entry = useActivity(id);

const activity = computed(() => entry.data.value);
const subject = computed(() => (activity.value ? htmlToText(subjectOf(activity.value)) : ''));
const changes = computed(() => changesOf(activity.value?.old_value, activity.value?.new_value));

const facts = computed(() => [
	{ label: __('Type'), value: activity.value?.object_type },
	{ label: __('Object'), value: activity.value?.object_id ? `#${activity.value.object_id}` : '' },
	{ label: __('When'), value: formatDateTime(activity.value?.created_at) },
	{ label: __('From'), value: activity.value?.ip_address },
]);

/** The person's page: the plugin's users screen when it replaces core's, core's profile otherwise. */
const userUrl = computed(() =>
	session.settings.use_modern_users_page === true ? `${session.urls.admin}users.php#/user/${activity.value?.user_id}` : `${session.urls.admin}user-edit.php?user_id=${activity.value?.user_id}`,
);

watch(subject, (value) => {
	if (value) {
		document.title = `${value} ‹ ${__('Activity log')}`;
	}
});

function back(): void {
	if (window.history.state?.back) {
		router.back();
	} else {
		router.push('/');
	}
}
</script>

<template>
	<PageHeader :title="subject || __('Entry')" back @back="back" />

	<div v-if="activity" class="mt-6 grid gap-6 lg:grid-cols-3">
		<Card :title="__('What changed')" class="lg:col-span-2">
			<p v-if="!changes.length" class="text-theme-sm text-ui-muted">{{ __('Nothing was recorded about what changed.') }}</p>
			<ul v-else class="flex flex-col gap-4">
				<li v-for="change in changes" :key="change.key">
					<p class="mb-1 text-theme-xs font-semibold uppercase tracking-wide text-ui-muted">{{ change.key }}</p>
					<div class="grid gap-2 sm:grid-cols-2">
						<div>
							<span class="sr-only">{{ __('Before') }}</span>
							<pre :class="['whitespace-pre-wrap break-words rounded-lg p-2 text-theme-xs', change.changed ? 'bg-ui-danger/10' : 'bg-ui-surface-muted']">{{ change.before }}</pre>
						</div>
						<div>
							<span class="sr-only">{{ __('After') }}</span>
							<pre :class="['whitespace-pre-wrap break-words rounded-lg p-2 text-theme-xs', change.changed ? 'bg-ui-success/10' : 'bg-ui-surface-muted']">{{ change.after }}</pre>
						</div>
					</div>
				</li>
			</ul>
		</Card>

		<div class="flex flex-col gap-6">
			<Card :title="__('Entry')">
				<p class="mb-4 flex items-center gap-2 text-theme-sm font-medium text-ui-text">
					<Icon :icon="lookOf(activity.action).icon" :class="lookOf(activity.action).tone" />
					{{ activity.action }}
				</p>
				<DescriptionList :items="facts" />
				<p v-if="activity.user_agent" class="mt-3 break-words text-theme-xs text-ui-muted">{{ activity.user_agent }}</p>
			</Card>

			<Card :title="__('Who')">
				<a v-if="activity.user_id" :href="userUrl" class="flex min-h-11 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-ui-primary">
					<Avatar :src="activity.user?.avatar" :name="htmlToText(userName(activity.user))" />
					<span class="min-w-0">
						<span class="block truncate text-theme-sm font-medium text-ui-text">{{ htmlToText(userName(activity.user)) || `#${activity.user_id}` }}</span>
						<span v-if="activity.user?.email" class="block truncate text-theme-xs text-ui-muted">{{ activity.user.email }}</span>
					</span>
				</a>
				<p v-else class="text-theme-sm text-ui-muted">{{ __('The site itself, with nobody signed in.') }}</p>
			</Card>
		</div>
	</div>

	<Card v-else-if="entry.error.value || !id" class="mt-6">
		<EmptyState icon="history" :title="__('This entry could not be loaded.')">
			<Button variant="outline" @click="router.push('/')">{{ __('Back to the log') }}</Button>
		</EmptyState>
	</Card>

	<div v-else class="mt-6 flex flex-col gap-4" role="status">
		<span class="sr-only">{{ __('Loading') }}</span>
		<Skeleton height="16rem" rounded="card" />
	</div>
</template>
