<script setup lang="ts">
import { computed, ref } from 'vue';
import { useMediaQuery } from '@/composables/useMediaQuery';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import { useSessionStore } from '@/stores/session';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import IconButton from '@/ui/IconButton.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { addMonths, canMoveTo, firstDayOfWeek, groupByDay, isMovable, isoDate, monthGrid, rescheduledDate, sameDay, sameMonth, startOfDay, weekdayNames, type CalendarPost } from './calendar';
import { useCalendarPosts, usePostMutations } from './queries';

/**
 * The editorial calendar: what is published, scheduled and drafted, on the day it is dated.
 *
 * Dragging a scheduled post or a draft to another day reschedules it at the same time of day. On a
 * phone a month grid is seven columns of nothing, so the same month is a list of days.
 */
const props = defineProps<{ restBase: string }>();

const session = useSessionStore();
const narrow = useMediaQuery('(max-width: 767px)');
const { reschedule } = usePostMutations();

const STATUS_STYLES: Record<string, { label: string; chip: string }> = {
	publish: { label: __('Published'), chip: 'border-success-500 bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-400' },
	future: { label: __('Scheduled'), chip: 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300' },
	draft: { label: __('Draft'), chip: 'border-gray-400 bg-gray-100 text-gray-700 dark:bg-white/5 dark:text-gray-300' },
	pending: { label: __('Pending'), chip: 'border-warning-500 bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-400' },
};

const MAX_IN_CELL = 3;
const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const dayLabel = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
const timeLabel = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

const weekStartsOn = firstDayOfWeek();
const weekdays = weekdayNames(weekStartsOn);
const today = startOfDay(new Date());

const month = ref(new Date(today.getFullYear(), today.getMonth(), 1));
const dragging = ref<CalendarPost | null>(null);
const overDay = ref<string | null>(null);
const expanded = ref<string | null>(null);

const days = computed(() => monthGrid(month.value, weekStartsOn));
const weeks = computed(() => Array.from({ length: 6 }, (_, week) => days.value.slice(week * 7, week * 7 + 7)));
const range = computed(() => ({ after: `${isoDate(days.value[0])}T00:00:00`, before: `${isoDate(days.value[days.value.length - 1])}T23:59:59` }));

const posts = useCalendarPosts(props.restBase, range);
const byDay = computed(() => groupByDay(posts.data.value ?? []));
const listed = computed(() => days.value.filter((day) => sameMonth(day, month.value) && byDay.value[isoDate(day)]?.length));

const titleOf = (post: CalendarPost) => htmlToText(post.title.raw ?? post.title.rendered) || __('(No title)');
const styleOf = (post: CalendarPost) => STATUS_STYLES[post.status] ?? STATUS_STYLES.draft;
const editUrl = (post: CalendarPost) => `${session.urls.admin}post.php?post=${post.id}&action=edit`;

function shown(day: Date): CalendarPost[] {
	const items = byDay.value[isoDate(day)] ?? [];

	return expanded.value === isoDate(day) ? items : items.slice(0, MAX_IN_CELL);
}

function onDragStart(event: DragEvent, post: CalendarPost): void {
	if (event.dataTransfer) {
		event.dataTransfer.effectAllowed = 'move';
		event.dataTransfer.setData('text/plain', String(post.id));
	}

	dragging.value = post;
}

function onDragEnd(): void {
	dragging.value = null;
	overDay.value = null;
}

function accepts(day: Date): boolean {
	return dragging.value !== null && canMoveTo(dragging.value, day, today);
}

function onDragOver(event: DragEvent, day: Date): void {
	if (accepts(day)) {
		event.preventDefault();
		overDay.value = isoDate(day);
	}
}

function onDrop(event: DragEvent, day: Date): void {
	event.preventDefault();
	overDay.value = null;

	const post = dragging.value;

	if (post && canMoveTo(post, day, today)) {
		reschedule.mutate({ restBase: props.restBase, post, date: rescheduledDate(post.date, day), message: sprintf(__('“%1$s” moved to %2$s'), titleOf(post), dayLabel.format(day)) });
	}

	dragging.value = null;
}
</script>

<template>
	<Card flush data-fd-component="posts-calendar">
		<div class="flex flex-wrap items-center justify-between gap-3 border-b border-ui-border px-4 py-3 md:px-6">
			<div class="flex items-center gap-2">
				<IconButton icon="chevron-left" :label="__('Previous month')" variant="outline" size="sm" class="max-sm:size-11" @click="month = addMonths(month, -1)" />
				<IconButton icon="chevron-right" :label="__('Next month')" variant="outline" size="sm" class="max-sm:size-11" @click="month = addMonths(month, 1)" />
				<h2 class="ms-2 text-theme-md font-semibold text-ui-text first-letter:uppercase" aria-live="polite">{{ monthLabel.format(month) }}</h2>
			</div>
			<div class="flex flex-wrap items-center gap-3">
				<ul class="hidden flex-wrap items-center gap-3 sm:flex" :aria-label="__('Legend')">
					<li v-for="(style, status) in STATUS_STYLES" :key="status" :class="['rounded-sm border-s-2 px-1.5 text-theme-xs', style.chip]">{{ style.label }}</li>
				</ul>
				<Button variant="outline" size="sm" class="max-sm:min-h-11" @click="month = new Date(today.getFullYear(), today.getMonth(), 1)">{{ __('Today') }}</Button>
			</div>
		</div>

		<div v-if="posts.isPending.value" class="flex flex-col gap-3 p-5">
			<Skeleton height="4rem" rounded="card" />
			<Skeleton height="4rem" rounded="card" />
		</div>

		<template v-else-if="narrow">
			<p v-if="!listed.length" class="px-5 py-10 text-center text-theme-sm text-ui-muted">{{ __('Nothing dated in this month.') }}</p>
			<ul v-else class="divide-y divide-ui-border">
				<li v-for="day in listed" :key="isoDate(day)" class="px-4 py-3">
					<h3 :class="['mb-2 text-theme-xs font-medium first-letter:uppercase', sameDay(day, today) ? 'text-ui-primary' : 'text-ui-muted']">{{ dayLabel.format(day) }}</h3>
					<ul class="flex flex-col gap-1.5">
						<li v-for="post in byDay[isoDate(day)]" :key="post.id">
							<a :href="editUrl(post)" :class="['flex min-h-11 items-center justify-between gap-2 rounded-sm border-s-2 px-2 text-theme-sm font-medium', styleOf(post).chip]">
								<span class="truncate">{{ titleOf(post) }}</span>
								<span class="shrink-0 text-theme-xs">{{ styleOf(post).label }} · {{ timeLabel.format(new Date(post.date)) }}</span>
							</a>
						</li>
					</ul>
				</li>
			</ul>
		</template>

		<div v-else role="grid" :aria-label="monthLabel.format(month)" :aria-busy="posts.isLoading.value">
			<div role="row" class="grid grid-cols-7 border-b border-ui-border">
				<span v-for="weekday in weekdays" :key="weekday.long" role="columnheader" :aria-label="weekday.long" class="py-2 text-center text-theme-xs font-medium uppercase text-ui-muted">{{ weekday.short }}</span>
			</div>
			<div v-for="(week, index) in weeks" :key="index" role="row" class="grid grid-cols-7">
				<div
					v-for="day in week"
					:key="isoDate(day)"
					role="gridcell"
					:data-day="isoDate(day)"
					:class="[
						'min-h-28 min-w-0 border-b border-e border-ui-border p-1.5 transition-colors last:border-e-0',
						sameMonth(day, month) ? '' : 'bg-ui-surface-muted/60',
						overDay === isoDate(day) ? 'bg-ui-primary/10' : '',
						dragging && !accepts(day) ? 'opacity-60' : '',
					]"
					@dragover="onDragOver($event, day)"
					@dragleave="overDay === isoDate(day) && (overDay = null)"
					@drop="onDrop($event, day)"
				>
					<span
						:class="[
							'mb-1 inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-theme-xs',
							sameDay(day, today) ? 'bg-ui-primary font-semibold text-ui-primary-contrast' : sameMonth(day, month) ? 'text-ui-text' : 'text-ui-muted',
						]"
					>
						{{ day.getDate() }}
					</span>
					<div class="flex flex-col gap-1">
						<a
							v-for="post in shown(day)"
							:key="post.id"
							:href="editUrl(post)"
							:draggable="isMovable(post)"
							:title="`${styleOf(post).label} · ${timeLabel.format(new Date(post.date))}`"
							:class="['block truncate rounded-sm border-s-2 px-1.5 py-0.5 text-theme-xs font-medium', styleOf(post).chip, dragging?.id === post.id ? 'opacity-40' : '']"
							@dragstart="onDragStart($event, post)"
							@dragend="onDragEnd"
						>
							{{ titleOf(post) }}
						</a>
					</div>
					<button
						v-if="(byDay[isoDate(day)]?.length ?? 0) > MAX_IN_CELL"
						type="button"
						class="mt-1 px-1.5 text-theme-xs font-medium text-ui-muted hover:text-ui-primary"
						@click="expanded = expanded === isoDate(day) ? null : isoDate(day)"
					>
						{{ expanded === isoDate(day) ? __('Show less') : sprintf(__('+%d more'), (byDay[isoDate(day)]?.length ?? 0) - MAX_IN_CELL) }}
					</button>
				</div>
			</div>
		</div>
	</Card>
</template>
