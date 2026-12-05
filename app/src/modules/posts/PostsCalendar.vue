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
	publish: { label: __('Published'), chip: 'fd:border-success-500 fd:bg-success-50 fd:text-success-700 fd:dark:bg-success-500/15 fd:dark:text-success-400' },
	future: { label: __('Scheduled'), chip: 'fd:border-brand-500 fd:bg-brand-50 fd:text-brand-700 fd:dark:bg-brand-500/15 fd:dark:text-brand-300' },
	draft: { label: __('Draft'), chip: 'fd:border-gray-400 fd:bg-gray-100 fd:text-gray-700 fd:dark:bg-white/5 fd:dark:text-gray-300' },
	pending: { label: __('Pending'), chip: 'fd:border-warning-500 fd:bg-warning-50 fd:text-warning-700 fd:dark:bg-warning-500/15 fd:dark:text-warning-400' },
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
		<div class="fd:flex fd:flex-wrap fd:items-center fd:justify-between fd:gap-3 fd:border-b fd:border-ui-border fd:px-4 fd:py-3 fd:md:px-6">
			<div class="fd:flex fd:items-center fd:gap-2">
				<IconButton icon="chevron-left" :label="__('Previous month')" variant="outline" size="sm" class="fd:max-sm:size-11" @click="month = addMonths(month, -1)" />
				<IconButton icon="chevron-right" :label="__('Next month')" variant="outline" size="sm" class="fd:max-sm:size-11" @click="month = addMonths(month, 1)" />
				<h2 class="fd:ms-2 fd:text-theme-md fd:font-semibold fd:text-ui-text fd:first-letter:uppercase" aria-live="polite">{{ monthLabel.format(month) }}</h2>
			</div>
			<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3">
				<ul class="fd:hidden fd:flex-wrap fd:items-center fd:gap-3 fd:sm:flex" :aria-label="__('Legend')">
					<li v-for="(style, status) in STATUS_STYLES" :key="status" :class="['fd:rounded-sm fd:border-s-2 fd:px-1.5 fd:text-theme-xs', style.chip]">{{ style.label }}</li>
				</ul>
				<Button variant="outline" size="sm" class="fd:max-sm:min-h-11" @click="month = new Date(today.getFullYear(), today.getMonth(), 1)">{{ __('Today') }}</Button>
			</div>
		</div>

		<div v-if="posts.isPending.value" class="fd:flex fd:flex-col fd:gap-3 fd:p-5">
			<Skeleton height="4rem" rounded="card" />
			<Skeleton height="4rem" rounded="card" />
		</div>

		<template v-else-if="narrow">
			<p v-if="!listed.length" class="fd:px-5 fd:py-10 fd:text-center fd:text-theme-sm fd:text-ui-muted">{{ __('Nothing dated in this month.') }}</p>
			<ul v-else class="fd:divide-y fd:divide-ui-border">
				<li v-for="day in listed" :key="isoDate(day)" class="fd:px-4 fd:py-3">
					<h3 :class="['fd:mb-2 fd:text-theme-xs fd:font-medium fd:first-letter:uppercase', sameDay(day, today) ? 'fd:text-ui-primary' : 'fd:text-ui-muted']">{{ dayLabel.format(day) }}</h3>
					<ul class="fd:flex fd:flex-col fd:gap-1.5">
						<li v-for="post in byDay[isoDate(day)]" :key="post.id">
							<a :href="editUrl(post)" :class="['fd:flex fd:min-h-11 fd:items-center fd:justify-between fd:gap-2 fd:rounded-sm fd:border-s-2 fd:px-2 fd:text-theme-sm fd:font-medium', styleOf(post).chip]">
								<span class="fd:truncate">{{ titleOf(post) }}</span>
								<span class="fd:shrink-0 fd:text-theme-xs">{{ styleOf(post).label }} · {{ timeLabel.format(new Date(post.date)) }}</span>
							</a>
						</li>
					</ul>
				</li>
			</ul>
		</template>

		<div v-else role="grid" :aria-label="monthLabel.format(month)" :aria-busy="posts.isLoading.value">
			<div role="row" class="fd:grid fd:grid-cols-7 fd:border-b fd:border-ui-border">
				<span v-for="weekday in weekdays" :key="weekday.long" role="columnheader" :aria-label="weekday.long" class="fd:py-2 fd:text-center fd:text-theme-xs fd:font-medium fd:uppercase fd:text-ui-muted">{{ weekday.short }}</span>
			</div>
			<div v-for="(week, index) in weeks" :key="index" role="row" class="fd:grid fd:grid-cols-7">
				<div
					v-for="day in week"
					:key="isoDate(day)"
					role="gridcell"
					:data-day="isoDate(day)"
					:class="[
						'fd:min-h-28 fd:min-w-0 fd:border-b fd:border-e fd:border-ui-border fd:p-1.5 fd:transition-colors fd:last:border-e-0',
						sameMonth(day, month) ? '' : 'fd:bg-ui-surface-muted/60',
						overDay === isoDate(day) ? 'fd:bg-ui-primary/10' : '',
						dragging && !accepts(day) ? 'fd:opacity-60' : '',
					]"
					@dragover="onDragOver($event, day)"
					@dragleave="overDay === isoDate(day) && (overDay = null)"
					@drop="onDrop($event, day)"
				>
					<span
						:class="[
							'fd:mb-1 fd:inline-flex fd:h-6 fd:min-w-6 fd:items-center fd:justify-center fd:rounded-full fd:px-1 fd:text-theme-xs',
							sameDay(day, today) ? 'fd:bg-ui-primary fd:font-semibold fd:text-ui-primary-contrast' : sameMonth(day, month) ? 'fd:text-ui-text' : 'fd:text-ui-muted',
						]"
					>
						{{ day.getDate() }}
					</span>
					<div class="fd:flex fd:flex-col fd:gap-1">
						<a
							v-for="post in shown(day)"
							:key="post.id"
							:href="editUrl(post)"
							:draggable="isMovable(post)"
							:title="`${styleOf(post).label} · ${timeLabel.format(new Date(post.date))}`"
							:class="['fd:block fd:truncate fd:rounded-sm fd:border-s-2 fd:px-1.5 fd:py-0.5 fd:text-theme-xs fd:font-medium', styleOf(post).chip, dragging?.id === post.id ? 'fd:opacity-40' : '']"
							@dragstart="onDragStart($event, post)"
							@dragend="onDragEnd"
						>
							{{ titleOf(post) }}
						</a>
					</div>
					<button
						v-if="(byDay[isoDate(day)]?.length ?? 0) > MAX_IN_CELL"
						type="button"
						class="fd:mt-1 fd:px-1.5 fd:text-theme-xs fd:font-medium fd:text-ui-muted fd:hover:text-ui-primary"
						@click="expanded = expanded === isoDate(day) ? null : isoDate(day)"
					>
						{{ expanded === isoDate(day) ? __('Show less') : sprintf(__('+%d more'), (byDay[isoDate(day)]?.length ?? 0) - MAX_IN_CELL) }}
					</button>
				</div>
			</div>
		</div>
	</Card>
</template>
