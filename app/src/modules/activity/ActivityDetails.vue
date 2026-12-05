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

	<div v-if="activity" class="fd:mt-6 fd:grid fd:gap-6 fd:lg:grid-cols-3">
		<Card :title="__('What changed')" class="fd:lg:col-span-2">
			<p v-if="!changes.length" class="fd:text-theme-sm fd:text-ui-muted">{{ __('Nothing was recorded about what changed.') }}</p>
			<ul v-else class="fd:flex fd:flex-col fd:gap-4">
				<li v-for="change in changes" :key="change.key">
					<p class="fd:mb-1 fd:text-theme-xs fd:font-semibold fd:uppercase fd:tracking-wide fd:text-ui-muted">{{ change.key }}</p>
					<div class="fd:grid fd:gap-2 fd:sm:grid-cols-2">
						<div>
							<span class="fd:sr-only">{{ __('Before') }}</span>
							<pre :class="['fd:whitespace-pre-wrap fd:break-words fd:rounded-lg fd:p-2 fd:text-theme-xs', change.changed ? 'fd:bg-ui-danger/10' : 'fd:bg-ui-surface-muted']">{{ change.before }}</pre>
						</div>
						<div>
							<span class="fd:sr-only">{{ __('After') }}</span>
							<pre :class="['fd:whitespace-pre-wrap fd:break-words fd:rounded-lg fd:p-2 fd:text-theme-xs', change.changed ? 'fd:bg-ui-success/10' : 'fd:bg-ui-surface-muted']">{{ change.after }}</pre>
						</div>
					</div>
				</li>
			</ul>
		</Card>

		<div class="fd:flex fd:flex-col fd:gap-6">
			<Card :title="__('Entry')">
				<p class="fd:mb-4 fd:flex fd:items-center fd:gap-2 fd:text-theme-sm fd:font-medium fd:text-ui-text">
					<Icon :icon="lookOf(activity.action).icon" :class="lookOf(activity.action).tone" />
					{{ activity.action }}
				</p>
				<DescriptionList :items="facts" />
				<p v-if="activity.user_agent" class="fd:mt-3 fd:break-words fd:text-theme-xs fd:text-ui-muted">{{ activity.user_agent }}</p>
			</Card>

			<Card :title="__('Who')">
				<a v-if="activity.user_id" :href="userUrl" class="fd:flex fd:min-h-11 fd:items-center fd:gap-3 fd:rounded-lg fd:focus-visible:outline-2 fd:focus-visible:outline-ui-primary">
					<Avatar :src="activity.user?.avatar" :name="htmlToText(userName(activity.user))" />
					<span class="fd:min-w-0">
						<span class="fd:block fd:truncate fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ htmlToText(userName(activity.user)) || `#${activity.user_id}` }}</span>
						<span v-if="activity.user?.email" class="fd:block fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ activity.user.email }}</span>
					</span>
				</a>
				<p v-else class="fd:text-theme-sm fd:text-ui-muted">{{ __('The site itself, with nobody signed in.') }}</p>
			</Card>
		</div>
	</div>

	<Card v-else-if="entry.error.value || !id" class="fd:mt-6">
		<EmptyState icon="history" :title="__('This entry could not be loaded.')">
			<Button variant="outline" @click="router.push('/')">{{ __('Back to the log') }}</Button>
		</EmptyState>
	</Card>

	<div v-else class="fd:mt-6 fd:flex fd:flex-col fd:gap-4" role="status">
		<span class="fd:sr-only">{{ __('Loading') }}</span>
		<Skeleton height="16rem" rounded="card" />
	</div>
</template>
