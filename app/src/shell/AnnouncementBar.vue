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
	info: { icon: 'info-circle', box: 'fd:border-blue-light-200 fd:bg-blue-light-50 fd:dark:border-blue-light-500/30 fd:dark:bg-blue-light-500/10', mark: 'fd:text-ui-info' },
	success: { icon: 'check-circle', box: 'fd:border-success-200 fd:bg-success-50 fd:dark:border-success-500/30 fd:dark:bg-success-500/10', mark: 'fd:text-ui-success' },
	warning: { icon: 'alert-triangle', box: 'fd:border-warning-200 fd:bg-warning-50 fd:dark:border-warning-500/30 fd:dark:bg-warning-500/10', mark: 'fd:text-ui-warning' },
	error: { icon: 'x-circle', box: 'fd:border-error-200 fd:bg-error-50 fd:dark:border-error-500/30 fd:dark:bg-error-500/10', mark: 'fd:text-ui-danger' },
} as const;

const tone = computed(() => TONES[notice.value?.meta?.notice_type ?? 'info'] ?? TONES.info);
</script>

<template>
	<div v-if="notice" role="status" :class="['fd:flex fd:flex-wrap fd:items-center fd:gap-x-4 fd:gap-y-2 fd:border-b fd:px-4 fd:py-2.5 fd:sm:px-6', tone.box]" data-fd-component="announcement-bar">
		<Icon :icon="tone.icon" :size="20" :class="tone.mark" />
		<p class="fd:min-w-0 fd:flex-1 fd:truncate fd:text-theme-sm fd:text-gray-700 fd:dark:text-gray-300">
			<strong v-if="notice.title?.rendered" class="fd:me-1.5 fd:font-semibold fd:text-gray-800 fd:dark:text-white/90">{{ htmlToText(notice.title.rendered) }}</strong>
			{{ htmlToText(notice.content?.rendered ?? '') }}
		</p>
		<div class="fd:flex fd:shrink-0 fd:items-center fd:gap-2">
			<Button size="sm" variant="outline" @click="emit('openPanel')">{{ __('Read more') }}</Button>
			<IconButton v-if="notice.meta?.dismissible !== false" icon="x" :label="__('Dismiss')" variant="ghost" size="sm" :loading="dismissing === notice.id" @click="dismiss(notice)" />
		</div>
	</div>
</template>
