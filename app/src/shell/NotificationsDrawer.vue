<script setup lang="ts">
import { computed, ref } from 'vue';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import Drawer from '@/ui/Drawer.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Notice from '@/ui/Notice.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { useAdminNotices, type AdminNotice, type WpNotice } from './useNotices';

/**
 * Everything waiting for attention on this screen: the announcements the site published and the
 * notices WordPress printed, both drawn from what the server said.
 *
 * Announcement bodies are authored in the WordPress editor and WordPress notices are the markup their
 * plugin printed in this same request, so both keep their HTML — the same trust WordPress gives them
 * when it prints them into the page.
 */
const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{ wpNotices: WpNotice[] }>();
const emit = defineEmits<{ dismissWpNotice: [id: string] }>();

const { notices, loading, dismiss, dismissing } = useAdminNotices();

const total = computed(() => notices.value.length + props.wpNotices.length);
const expanded = ref<number[]>([]);

const PREVIEW = 180;
const isLong = (notice: AdminNotice) => htmlToText(notice.content?.rendered ?? '').length > PREVIEW;
const preview = (notice: AdminNotice) => `${htmlToText(notice.content?.rendered ?? '').slice(0, PREVIEW).replace(/\s+\S*$/, '')}…`;
const toggle = (id: number) => (expanded.value = expanded.value.includes(id) ? expanded.value.filter((entry) => entry !== id) : [...expanded.value, id]);
const tone = (notice: AdminNotice) => (notice.meta?.notice_type === 'error' ? 'error' : (notice.meta?.notice_type ?? 'info'));
const date = (value: string) => new Intl.DateTimeFormat(document.documentElement.lang || undefined, { dateStyle: 'medium' }).format(new Date(value));
</script>

<template>
	<Drawer v-model:open="open" :title="__('Notifications')" side="right" width="min(28rem, 92vw)">
		<div class="grid gap-4 p-4" data-fd-component="notifications">
			<p class="text-theme-sm text-ui-muted">{{ total ? sprintf(__('%d waiting for you'), total) : __('Nothing waiting') }}</p>

			<template v-if="loading">
				<Skeleton height="5rem" rounded="card" />
				<Skeleton height="5rem" rounded="card" />
			</template>

			<Notice v-for="notice in notices" :key="notice.id" :tone="tone(notice)" :title="htmlToText(notice.title?.rendered ?? '')">
				<p v-if="notice.date" class="mb-1 text-theme-xs text-ui-muted"><time :datetime="notice.date">{{ date(notice.date) }}</time></p>
				<div v-if="expanded.includes(notice.id) || !isLong(notice)" class="fd-notice-content" v-html="notice.content?.rendered ?? ''" />
				<p v-else>{{ preview(notice) }}</p>
				<div class="mt-3 flex items-center gap-2">
					<Button v-if="isLong(notice)" variant="ghost" size="sm" @click="toggle(notice.id)">
						{{ expanded.includes(notice.id) ? __('Show less') : __('Read more') }}
					</Button>
					<Button v-if="notice.meta?.dismissible !== false" variant="outline" size="sm" :loading="dismissing === notice.id" @click="dismiss(notice)">
						{{ __('Dismiss') }}
					</Button>
				</div>
			</Notice>

			<section v-if="wpNotices.length" class="grid gap-3">
				<h2 class="text-theme-xs uppercase tracking-wide text-ui-muted">{{ __('From WordPress') }}</h2>
				<Notice
					v-for="notice in wpNotices"
					:key="notice.id"
					:tone="notice.type"
					:dismissible="notice.dismissible"
					class="wp-notifications-container"
					@dismiss="emit('dismissWpNotice', notice.id)"
				>
					<div class="fd-wp-notice" v-html="notice.html" />
				</Notice>
			</section>

			<EmptyState v-if="!loading && !total" icon="check-circle" :title="__('All caught up')" :description="__('No notifications on this screen.')" />
		</div>
	</Drawer>
</template>
