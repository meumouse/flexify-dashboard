<script setup lang="ts">
import { computed } from 'vue';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import IconButton from '@/ui/IconButton.vue';
import Icon from '@/ui/icons/Icon.vue';
import { useAdminNotices } from './useNotices';

/**
 * The newest announcement marked "show as a bar", across the top of every screen. One at a time: a
 * stack of bars would push the page down by however many the site published; the rest wait in the
 * notifications panel, which "Read more" opens.
 */
const emit = defineEmits<{ openPanel: [] }>();

const { notices, dismiss, dismissing } = useAdminNotices();
const notice = computed(() => notices.value.find((entry) => entry.meta?.display === 'bar'));

const TONES = {
	info: { icon: 'info-circle', box: 'border-blue-light-200 bg-blue-light-50 dark:border-blue-light-500/30 dark:bg-blue-light-500/10', mark: 'text-ui-info' },
	success: { icon: 'check-circle', box: 'border-success-200 bg-success-50 dark:border-success-500/30 dark:bg-success-500/10', mark: 'text-ui-success' },
	warning: { icon: 'alert-triangle', box: 'border-warning-200 bg-warning-50 dark:border-warning-500/30 dark:bg-warning-500/10', mark: 'text-ui-warning' },
	error: { icon: 'x-circle', box: 'border-error-200 bg-error-50 dark:border-error-500/30 dark:bg-error-500/10', mark: 'text-ui-danger' },
} as const;

const tone = computed(() => TONES[notice.value?.meta?.notice_type ?? 'info'] ?? TONES.info);
</script>

<template>
	<div v-if="notice" role="status" :class="['flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-2.5 sm:px-6', tone.box]" data-fd-component="announcement-bar">
		<Icon :icon="tone.icon" :size="20" :class="tone.mark" />
		<p class="min-w-0 flex-1 truncate text-theme-sm text-gray-700 dark:text-gray-300">
			<strong v-if="notice.title?.rendered" class="me-1.5 font-semibold text-gray-800 dark:text-white/90">{{ htmlToText(notice.title.rendered) }}</strong>
			{{ htmlToText(notice.content?.rendered ?? '') }}
		</p>
		<div class="flex shrink-0 items-center gap-2">
			<Button size="sm" variant="outline" @click="emit('openPanel')">{{ __('Read more') }}</Button>
			<IconButton v-if="notice.meta?.dismissible !== false" icon="x" :label="__('Dismiss')" variant="ghost" size="sm" :loading="dismissing === notice.id" @click="dismiss(notice)" />
		</div>
	</div>
</template>
