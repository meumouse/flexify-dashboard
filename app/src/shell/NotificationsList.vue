<script setup lang="ts">
import { computed, ref } from 'vue';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Notice from '@/ui/Notice.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { useAdminNotices, useFatalErrors, type AdminNotice, type WpNotice } from './useNotices';

/**
 * Everything waiting for attention on this screen: the fatal errors WooCommerce logged, the
 * announcements the site published and the notices WordPress printed, all drawn from what the server
 * said. `NotificationsDrawer` decides what holds it.
 *
 * Announcement bodies are authored in the WordPress editor and WordPress notices are the markup their
 * plugin printed in this same request, so both keep their HTML — the same trust WordPress gives them
 * when it prints them into the page.
 */
const props = defineProps<{ wpNotices: WpNotice[] }>();
const emit = defineEmits<{ dismissWpNotice: [id: string] }>();

const { notices, loading, dismiss, dismissing } = useAdminNotices();

const fatal = useFatalErrors();

const total = computed(() => fatal.errors.value.length + notices.value.length + props.wpNotices.length);
const dateTime = (value: string) => new Intl.DateTimeFormat(document.documentElement.lang || undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
const expanded = ref<number[]>([]);

const PREVIEW = 180;
const isLong = (notice: AdminNotice) => htmlToText(notice.content?.rendered ?? '').length > PREVIEW;
const preview = (notice: AdminNotice) => `${htmlToText(notice.content?.rendered ?? '').slice(0, PREVIEW).replace(/\s+\S*$/, '')}…`;
const toggle = (id: number) => (expanded.value = expanded.value.includes(id) ? expanded.value.filter((entry) => entry !== id) : [...expanded.value, id]);
const tone = (notice: AdminNotice) => (notice.meta?.notice_type === 'error' ? 'error' : (notice.meta?.notice_type ?? 'info'));
const date = (value: string) => new Intl.DateTimeFormat(document.documentElement.lang || undefined, { dateStyle: 'medium' }).format(new Date(value));
</script>

<template>
	<div class="fd:grid fd:gap-4" data-fd-component="notifications">
		<p class="fd:text-theme-sm fd:text-ui-muted">{{ total ? sprintf(__('%d waiting for you'), total) : __('Nothing waiting') }}</p>

		<template v-if="loading">
			<Skeleton height="5rem" rounded="card" />
			<Skeleton height="5rem" rounded="card" />
		</template>

		<!-- First: a fatal error is the one thing here that means the site broke for someone. -->
		<section v-if="fatal.errors.value.length" class="fd:grid fd:gap-3" data-fd-component="fatal-errors">
			<div class="fd:flex fd:items-center fd:justify-between fd:gap-2">
				<h2 class="fd:text-theme-xs fd:uppercase fd:tracking-wide fd:text-ui-muted">{{ __('Fatal errors') }}</h2>
				<Button variant="ghost" size="sm" :loading="fatal.dismissing.value" @click="fatal.dismiss()">{{ __('Dismiss all') }}</Button>
			</div>
			<Notice v-for="error in fatal.errors.value" :key="error.id" tone="error" plain>
				<p class="fd:break-words">{{ error.message }}</p>
				<p v-if="error.file" class="fd:mt-1 fd:break-all fd:font-mono fd:text-theme-xs fd:text-ui-muted">{{ error.file }}:{{ error.line }}</p>
				<p class="fd:mt-1 fd:text-theme-xs fd:text-ui-muted">
					<time :datetime="error.last">{{ dateTime(error.last) }}</time>
					<template v-if="error.count > 1"> · {{ sprintf(__('%d times'), error.count) }}</template>
				</p>
			</Notice>
			<Button :href="fatal.logsUrl" variant="outline" size="sm" class="fd:justify-self-start">{{ __('Open the logs') }}</Button>
		</section>

		<Notice v-for="notice in notices" :key="notice.id" plain :tone="tone(notice)" :title="htmlToText(notice.title?.rendered ?? '')">
			<p v-if="notice.date" class="fd:mb-1 fd:text-theme-xs fd:text-ui-muted"><time :datetime="notice.date">{{ date(notice.date) }}</time></p>
			<div v-if="expanded.includes(notice.id) || !isLong(notice)" class="fd-notice-content" v-html="notice.content?.rendered ?? ''" />
			<p v-else>{{ preview(notice) }}</p>
			<div class="fd:mt-3 fd:flex fd:items-center fd:gap-2">
				<Button v-if="isLong(notice)" variant="ghost" size="sm" @click="toggle(notice.id)">
					{{ expanded.includes(notice.id) ? __('Show less') : __('Read more') }}
				</Button>
				<Button v-if="notice.meta?.dismissible !== false" variant="outline" size="sm" :loading="dismissing === notice.id" @click="dismiss(notice)">
					{{ __('Dismiss') }}
				</Button>
			</div>
		</Notice>

		<section v-if="wpNotices.length" class="fd:grid fd:gap-3">
			<h2 class="fd:text-theme-xs fd:uppercase fd:tracking-wide fd:text-ui-muted">{{ __('From WordPress') }}</h2>
			<Notice
				v-for="notice in wpNotices"
				:key="notice.id"
				:tone="notice.type"
				plain
				:dismissible="notice.dismissible"
				class="wp-notifications-container"
				@dismiss="emit('dismissWpNotice', notice.id)"
			>
				<div class="fd-wp-notice" v-html="notice.html" />
			</Notice>
		</section>

		<EmptyState v-if="!loading && !total" icon="check-circle" :title="__('All caught up')" :description="__('No notifications on this screen.')" />
	</div>
</template>
