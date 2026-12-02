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
	{ key: 'image', label: __('Images'), icon: 'image', tone: 'bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-400' },
	{ key: 'video', label: __('Video'), icon: 'video', tone: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300' },
	{ key: 'audio', label: __('Audio'), icon: 'music', tone: 'bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-400' },
	{ key: 'document', label: __('Documents'), icon: 'file-detail', tone: 'bg-ui-surface-muted text-ui-text' },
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
	<div v-if="!analytics.error.value" class="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-5" data-fd-component="media-overview">
		<button
			v-for="kind in KINDS"
			:key="kind.key"
			type="button"
			:aria-pressed="active === kind.key"
			:class="[
				'flex min-h-11 items-center gap-3 rounded-2xl border bg-ui-surface p-3 text-left transition-colors md:gap-4 md:p-4',
				active === kind.key ? 'border-ui-primary ring-2 ring-ui-primary/20' : 'border-ui-border hover:border-ui-muted',
			]"
			@click="pick(kind.key)"
		>
			<span :class="['flex size-10 shrink-0 items-center justify-center rounded-xl', kind.tone]" aria-hidden="true"><Icon :icon="kind.icon" :size="20" /></span>
			<span class="min-w-0 flex-1">
				<span class="block truncate text-theme-sm font-medium text-ui-text">{{ kind.label }}</span>
				<Skeleton v-if="analytics.isPending.value" width="5rem" class="mt-1" />
				<span v-else class="block truncate text-theme-xs text-ui-muted">{{ sprintf(__('%s files'), counts[kind.key].toLocaleString()) }} · {{ share(counts[kind.key]) }}%</span>
			</span>
		</button>

		<div class="col-span-2 rounded-2xl border border-ui-border bg-ui-surface p-4 xl:col-span-1">
			<div class="flex items-center justify-between gap-3">
				<span class="text-theme-sm font-medium text-ui-text">{{ __('Storage') }}</span>
				<Skeleton v-if="analytics.isPending.value" width="4rem" />
				<span v-else class="text-theme-sm font-semibold text-ui-text">{{ analytics.data.value?.total_size_formatted ?? formatBytes(analytics.data.value?.total_size ?? 0) }}</span>
			</div>
			<!-- The share of files nothing uses: the part of the storage that could be won back. -->
			<Progress :value="share(unused)" :label="__('Unused files')" tone="warning" class="mt-3" />
			<p class="mt-2 text-theme-xs text-ui-muted">{{ analytics.isPending.value ? '' : sprintf(__('%1$s of %2$s files unused'), unused.toLocaleString(), total.toLocaleString()) }}</p>
		</div>
	</div>
</template>
