<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import CardState from './CardState.vue';
import StatRow from './StatRow.vue';
import { compactNumber, useCardQuery } from './shared';

/** The media library at a glance: how many files, how much space, what is unused or large. */
type MediaAnalytics = {
	total_files?: number;
	total_size?: number;
	total_size_formatted?: string;
	recent_uploads?: number;
	unused_media?: number;
	large_files_estimate?: number;
	file_types?: { file_type: string; count: number | string }[];
};

const media = useCardQuery<MediaAnalytics>(['media-analytics'], 'flexify-dashboard/v1/media-analytics');

const bytes = (value: number) => {
	const units = ['B', 'KB', 'MB', 'GB', 'TB'];
	const step = value > 0 ? Math.min(units.length - 1, Math.floor(Math.log(value) / Math.log(1024))) : 0;

	return `${(value / 1024 ** step).toFixed(step ? 2 : 0)} ${units[step]}`;
};

const stats = computed(() => {
	const data = media.data.value ?? {};

	return [
		{ label: __('Files'), value: compactNumber(data.total_files ?? 0), icon: 'image' },
		{ label: __('Size'), value: data.total_size_formatted ?? bytes(data.total_size ?? 0), icon: 'package' },
		{ label: __('Recent'), value: compactNumber(data.recent_uploads ?? 0), icon: 'clock' },
	];
});
</script>

<template>
	<CardState v-if="media.isLoading.value" state="loading" />
	<CardState v-else-if="media.error.value || !media.data.value" state="error" />
	<div v-else>
		<StatRow :stats="stats" />
		<dl class="fd:grid fd:gap-2 fd:text-theme-sm">
			<div class="fd:flex fd:justify-between fd:gap-4">
				<dt class="fd:text-gray-500 fd:dark:text-gray-400">{{ __('Unused media') }}</dt>
				<dd class="fd:font-medium fd:text-gray-800 fd:dark:text-white/90">{{ compactNumber(media.data.value.unused_media ?? 0) }}</dd>
			</div>
			<div class="fd:flex fd:justify-between fd:gap-4">
				<dt class="fd:text-gray-500 fd:dark:text-gray-400">{{ __('Large files') }}</dt>
				<dd class="fd:font-medium fd:text-gray-800 fd:dark:text-white/90">{{ compactNumber(media.data.value.large_files_estimate ?? 0) }}</dd>
			</div>
		</dl>
		<div v-if="media.data.value.file_types?.length" class="fd:mt-4 fd:flex fd:flex-wrap fd:gap-2">
			<span v-for="type in media.data.value.file_types" :key="type.file_type" class="fd:rounded-full fd:bg-gray-100 fd:px-2.5 fd:py-1 fd:text-theme-xs fd:text-gray-600 fd:dark:bg-gray-800 fd:dark:text-gray-400">
				{{ type.file_type }} · {{ compactNumber(Number(type.count)) }}
			</span>
		</div>
	</div>
</template>
