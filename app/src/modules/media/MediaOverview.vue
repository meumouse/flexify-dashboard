<script setup lang="ts">
import { computed } from 'vue';
import { __, sprintf } from '@/core/i18n';
import Progress from '@/ui/Progress.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Icon from '@/ui/icons/Icon.vue';
import { formatBytes, typeBreakdown, type MediaTypeKey } from './media';
import { useMediaAnalytics } from './queries';

/**
 * The library at a glance, above the files: how many of each kind, and how much room it all takes.
 * Each kind is also the way into it: choosing one narrows the library to that type.
 */
const props = defineProps<{
	/** The type tab that is open, so its tile reads as chosen. */
	active: string;
}>();

const emit = defineEmits<{ pick: [type: string] }>();

const KINDS: { key: Exclude<MediaTypeKey, 'other'>; label: string; icon: string; tone: string }[] = [
	{ key: 'image', label: __('Images'), icon: 'image', tone: 'fd:bg-success-50 fd:text-success-700 fd:dark:bg-success-500/15 fd:dark:text-success-400' },
	{ key: 'video', label: __('Video'), icon: 'video', tone: 'fd:bg-brand-50 fd:text-brand-700 fd:dark:bg-brand-500/15 fd:dark:text-brand-300' },
	{ key: 'audio', label: __('Audio'), icon: 'music', tone: 'fd:bg-warning-50 fd:text-warning-700 fd:dark:bg-warning-500/15 fd:dark:text-warning-400' },
	{ key: 'document', label: __('Documents'), icon: 'file-detail', tone: 'fd:bg-ui-surface-muted fd:text-ui-text' },
];

const analytics = useMediaAnalytics();
const counts = computed(() => typeBreakdown(analytics.data.value?.file_types));
const total = computed(() => analytics.data.value?.total_files ?? 0);
const unused = computed(() => analytics.data.value?.unused_media ?? 0);
const share = (count: number) => (total.value ? Math.round((count / total.value) * 100) : 0);

function pick(key: string): void {
	emit('pick', props.active === key ? 'all' : key);
}
</script>

<template>
	<!-- A convenience: without the counts the library below still works, so a failure hides it. -->
	<div v-if="!analytics.error.value" class="fd:grid fd:grid-cols-2 fd:gap-3 fd:md:gap-4 fd:xl:grid-cols-5" data-fd-component="media-overview">
		<button
			v-for="kind in KINDS"
			:key="kind.key"
			type="button"
			:aria-pressed="active === kind.key"
			:class="[
				'fd:flex fd:min-h-11 fd:items-center fd:gap-3 fd:rounded-2xl fd:border fd:bg-ui-surface fd:p-3 fd:text-left fd:transition-colors fd:md:gap-4 fd:md:p-4',
				active === kind.key ? 'fd:border-ui-primary fd:ring-2 fd:ring-ui-primary/20' : 'fd:border-ui-border fd:hover:border-ui-muted',
			]"
			@click="pick(kind.key)"
		>
			<span :class="['fd:flex fd:size-10 fd:shrink-0 fd:items-center fd:justify-center fd:rounded-xl', kind.tone]" aria-hidden="true"><Icon :icon="kind.icon" :size="20" /></span>
			<span class="fd:min-w-0 fd:flex-1">
				<span class="fd:block fd:truncate fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ kind.label }}</span>
				<Skeleton v-if="analytics.isPending.value" width="5rem" class="fd:mt-1" />
				<span v-else class="fd:block fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ sprintf(__('%s files'), counts[kind.key].toLocaleString()) }} · {{ share(counts[kind.key]) }}%</span>
			</span>
		</button>

		<div class="fd:col-span-2 fd:rounded-2xl fd:border fd:border-ui-border fd:bg-ui-surface fd:p-4 fd:xl:col-span-1">
			<div class="fd:flex fd:items-center fd:justify-between fd:gap-3">
				<span class="fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ __('Storage') }}</span>
				<Skeleton v-if="analytics.isPending.value" width="4rem" />
				<span v-else class="fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ analytics.data.value?.total_size_formatted ?? formatBytes(analytics.data.value?.total_size ?? 0) }}</span>
			</div>
			<!-- The share of files nothing uses: the part of the storage that could be won back. -->
			<Progress :value="share(unused)" :label="__('Unused files')" tone="warning" class="fd:mt-3" />
			<p class="fd:mt-2 fd:text-theme-xs fd:text-ui-muted">{{ analytics.isPending.value ? '' : sprintf(__('%1$s of %2$s files unused'), unused.toLocaleString(), total.toLocaleString()) }}</p>
		</div>
	</div>
</template>
