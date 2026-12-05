<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { __ } from '@/core/i18n';
import { addDays, addMonths, firstDayOfWeek, isDayAllowed, isoDate, monthGrid, parseIsoDate, sameMonth, weekdayNames } from '@/shared/dates/calendar';
import Icon from '@/ui/icons/Icon.vue';
import Select from './Select.vue';
import { dateLocale } from './dates';

/**
 * One month of days to pick from: the grid inside `DatePicker` and `DateRangePicker`.
 *
 * It draws a selection and reports what is picked; what a pick means (a single day, the start or the
 * end of a period) is up to whoever uses it. A single day is a period that starts and ends on it.
 *
 * The month and the year are two selects, so a day years away is two choices and not dozens of
 * presses on an arrow.
 *
 * Keyboard: the arrows move by day and by week, Home and End go to the ends of the week, Page Up and
 * Page Down change the month. Moving past the edge of the month turns the page.
 */
const month = defineModel<Date>('month', { required: true });

const props = withDefaults(
	defineProps<{
		/** First selected day, `YYYY-MM-DD`. */
		start?: string;
		/** Last selected day; the same as `start` for a single day, empty while a period is half picked. */
		end?: string;
		/** The day under the pointer while a period is half picked: the period is drawn up to it. */
		preview?: string;
		/** First day that can be picked. */
		min?: string;
		/** Last day that can be picked. */
		max?: string;
		/** `false` hides the button to the previous month (the second of two months side by side). */
		previous?: boolean;
		/** `false` hides the button to the next month (the first of two months side by side). */
		next?: boolean;
	}>(),
	{ start: '', end: '', preview: '', min: undefined, max: undefined, previous: true, next: true },
);

const emit = defineEmits<{
	/** A day was chosen. */
	pick: [day: string];
	/** The pointer or the focus is on a day; `''` when it left the grid. */
	hover: [day: string];
}>();

const locale = dateLocale();
const weekStartsOn = firstDayOfWeek(locale);
const weekdays = weekdayNames(weekStartsOn, locale);
const monthLabel = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' });
const dayLabel = new Intl.DateTimeFormat(locale, { dateStyle: 'full' });
const today = isoDate(new Date());

const monthName = new Intl.DateTimeFormat(locale, { month: 'long' });
const monthOptions = Array.from({ length: 12 }, (_, index) => {
	const name = monthName.format(new Date(2026, index, 1));

	return { value: String(index), label: name.charAt(0).toUpperCase() + name.slice(1) };
});

/** A century back and a decade ahead unless the bounds say otherwise; the year in view is always listed. */
const yearOptions = computed(() => {
	const thisYear = new Date().getFullYear();
	const viewed = month.value.getFullYear();
	const first = Math.min(viewed, Number(props.min?.slice(0, 4)) || thisYear - 100);
	const last = Math.max(viewed, Number(props.max?.slice(0, 4)) || thisYear + 10);

	return Array.from({ length: last - first + 1 }, (_, index) => ({ value: String(first + index), label: String(first + index) }));
});

const grid = ref<HTMLElement | null>(null);

const weeks = computed(() => {
	const days = monthGrid(month.value, weekStartsOn).map((date) => ({ date, iso: isoDate(date), inMonth: sameMonth(date, month.value) }));

	return Array.from({ length: 6 }, (_, row) => days.slice(row * 7, row * 7 + 7));
});

/** The period to draw, in order: what is selected, or the start up to the day under the pointer. */
const span = computed(() => {
	const other = props.end || (props.start ? props.preview : '');

	if (!props.start || !other) {
		return { from: props.start, to: props.start };
	}

	return props.start <= other ? { from: props.start, to: other } : { from: other, to: props.start };
});

const isEndpoint = (day: string) => day !== '' && (day === props.start || day === props.end);
const inSpan = (day: string) => span.value.from !== span.value.to && day >= span.value.from && day <= span.value.to;

/** The one day that takes the Tab key: where the arrows last were, else the selection, else today, else the 1st. */
const cursor = ref('');

const tabStop = computed(() => {
	const inThisMonth = (day: string) => {
		const date = parseIsoDate(day);

		return date !== null && sameMonth(date, month.value);
	};

	return [cursor.value, props.start, today].find(inThisMonth) ?? isoDate(month.value);
});

function focusDay(day: string): void {
	grid.value?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus();
}

async function moveTo(date: Date): Promise<void> {
	const day = isoDate(date);

	// The arrows stop at the bounds instead of landing on a day that cannot be picked.
	if (!isDayAllowed(day, props.min, props.max)) {
		return;
	}

	cursor.value = day;

	if (!sameMonth(date, month.value)) {
		month.value = addMonths(date, 0);
	}

	await nextTick();
	focusDay(day);
}

function onKeydown(event: KeyboardEvent): void {
	const current = parseIsoDate((event.target as HTMLElement).dataset?.day);

	if (!current) {
		return;
	}

	const column = (current.getDay() - weekStartsOn + 7) % 7;
	const sameDayOfMonth = (months: number) => {
		const target = addMonths(current, months);
		const last = addDays(addMonths(target, 1), -1).getDate();

		return new Date(target.getFullYear(), target.getMonth(), Math.min(current.getDate(), last));
	};

	const targets: Record<string, () => Date> = {
		ArrowLeft: () => addDays(current, -1),
		ArrowRight: () => addDays(current, 1),
		ArrowUp: () => addDays(current, -7),
		ArrowDown: () => addDays(current, 7),
		Home: () => addDays(current, -column),
		End: () => addDays(current, 6 - column),
		PageUp: () => sameDayOfMonth(-1),
		PageDown: () => sameDayOfMonth(1),
	};

	const target = targets[event.key];

	if (target) {
		event.preventDefault();
		void moveTo(target());
	}
}

// A month turned with the buttons leaves the cursor behind; the tab stop falls back on its own.
watch(month, (value) => {
	const date = parseIsoDate(cursor.value);

	if (date && !sameMonth(date, value)) {
		cursor.value = '';
	}
});
</script>

<template>
	<div class="fd:flex fd:min-w-0 fd:flex-col fd:gap-2" data-fd-component="calendar">
		<div class="fd:flex fd:items-center fd:justify-between fd:gap-2">
			<button
				v-if="previous"
				type="button"
				class="fd:flex fd:size-9 fd:shrink-0 fd:cursor-pointer fd:items-center fd:justify-center fd:rounded-lg fd:text-ui-muted fd:hover:bg-ui-surface-muted fd:hover:text-ui-text fd:focus-visible:outline-2 fd:focus-visible:outline-ui-primary fd:max-sm:size-11"
				:aria-label="__('Previous month')"
				@click="month = addMonths(month, -1)"
			>
				<Icon icon="chevron-left" :size="18" />
			</button>
			<span v-else class="fd:size-9 fd:shrink-0 fd:max-sm:size-11" />
			<div class="fd:flex fd:min-w-0 fd:flex-1 fd:items-center fd:justify-center fd:gap-2">
				<div class="fd:min-w-0 fd:flex-1">
					<Select :model-value="String(month.getMonth())" :options="monthOptions" size="sm" :searchable="false" :aria-label="__('Month')" @update:model-value="month = new Date(month.getFullYear(), Number($event), 1)" />
				</div>
				<div class="fd:w-24 fd:shrink-0">
					<Select :model-value="String(month.getFullYear())" :options="yearOptions" size="sm" :aria-label="__('Year')" @update:model-value="month = new Date(Number($event), month.getMonth(), 1)" />
				</div>
			</div>
			<button
				v-if="next"
				type="button"
				class="fd:flex fd:size-9 fd:shrink-0 fd:cursor-pointer fd:items-center fd:justify-center fd:rounded-lg fd:text-ui-muted fd:hover:bg-ui-surface-muted fd:hover:text-ui-text fd:focus-visible:outline-2 fd:focus-visible:outline-ui-primary fd:max-sm:size-11"
				:aria-label="__('Next month')"
				@click="month = addMonths(month, 1)"
			>
				<Icon icon="chevron-right" :size="18" />
			</button>
			<span v-else class="fd:size-9 fd:shrink-0 fd:max-sm:size-11" />
		</div>

		<table ref="grid" role="grid" class="fd:w-full fd:table-fixed fd:border-separate fd:border-spacing-x-0 fd:border-spacing-y-0.5" :aria-label="monthLabel.format(month)" @keydown="onKeydown" @mouseleave="emit('hover', '')">
			<thead>
				<tr>
					<th v-for="weekday in weekdays" :key="weekday.long" scope="col" class="fd:h-9 fd:p-0 fd:text-center fd:text-theme-xs fd:font-medium fd:text-ui-muted" :abbr="weekday.long">
						{{ weekday.short.slice(0, 1).toUpperCase() }}
					</th>
				</tr>
			</thead>
			<tbody>
				<tr v-for="(week, row) in weeks" :key="row">
					<td
						v-for="(day, column) in week"
						:key="day.iso"
						role="gridcell"
						:aria-selected="day.inMonth ? isEndpoint(day.iso) || inSpan(day.iso) : undefined"
						:class="[
							'fd:p-0 fd:text-center',
							day.inMonth && inSpan(day.iso) ? 'fd:bg-ui-primary/15' : '',
							day.inMonth && inSpan(day.iso) && (day.iso === span.from || column === 0 || day.date.getDate() === 1) ? 'fd:rounded-s-lg' : '',
							day.inMonth && inSpan(day.iso) && (day.iso === span.to || column === 6 || !week[column + 1]?.inMonth) ? 'fd:rounded-e-lg' : '',
						]"
					>
						<button
							v-if="day.inMonth"
							type="button"
							:data-day="day.iso"
							:tabindex="day.iso === tabStop ? 0 : -1"
							:disabled="!isDayAllowed(day.iso, min, max)"
							:aria-label="dayLabel.format(day.date)"
							:aria-current="day.iso === today ? 'date' : undefined"
							:class="[
								'fd:h-10 fd:w-full fd:cursor-pointer fd:rounded-lg fd:text-theme-sm fd:transition-colors fd:duration-(--fd-ui-duration) fd:focus-visible:outline-2 fd:focus-visible:outline-offset-1 fd:focus-visible:outline-ui-primary fd:disabled:cursor-not-allowed fd:disabled:opacity-40 fd:max-sm:h-11',
								isEndpoint(day.iso) ? 'fd:bg-ui-primary fd:font-semibold fd:text-ui-primary-contrast' : 'fd:text-ui-text fd:hover:bg-ui-surface-muted',
								day.iso === today && !isEndpoint(day.iso) ? 'fd:font-semibold fd:text-ui-primary' : '',
							]"
							@click="emit('pick', day.iso)"
							@mouseenter="emit('hover', day.iso)"
							@focus="emit('hover', day.iso)"
						>
							{{ day.date.getDate() }}
						</button>
						<!-- Days of the neighbouring months only fill the week: they belong to the month they are picked in. -->
						<span v-else aria-hidden="true" class="fd:flex fd:h-10 fd:items-center fd:justify-center fd:text-theme-sm fd:text-ui-muted fd:max-sm:h-11">{{ day.date.getDate() }}</span>
					</td>
				</tr>
			</tbody>
		</table>
	</div>
</template>
