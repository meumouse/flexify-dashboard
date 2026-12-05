<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';
import { __ } from '@/core/i18n';
import { useMediaQuery } from '@/composables/useMediaQuery';
import { addMonths, dateFieldPattern, formatDateField, isDayAllowed, isoDate, parseDateField, parseIsoDate } from '@/shared/dates/calendar';
import Icon from '@/ui/icons/Icon.vue';
import Button from './Button.vue';
import Calendar from './Calendar.vue';
import Popover from './Popover.vue';
import { dateLocale, type DateRangePreset, type DateRangeValue } from './dates';
import { controlBase, controlSizes, useFieldContext, type ControlSize } from './form';

/**
 * A period: two days picked on a calendar, or one of the ready-made periods beside it.
 *
 * The control shows the period in words; the panel has the presets, the two dates as fields that can
 * be typed, and the months to pick on (two side by side where there is room). A preset applies at
 * once; days picked by hand apply with the button, so the screen does not reload its data halfway
 * through a period. On a phone the panel is a bottom sheet.
 */
const model = defineModel<DateRangeValue>({ required: true });

const props = withDefaults(
	defineProps<{
		/** Ready-made periods, listed beside the calendar. */
		presets?: DateRangePreset[];
		/**
		 * The preset in use. Left out, it is the first one that covers the same days as the value. A
		 * screen that keeps the preset itself ("this month", which is other days tomorrow) passes it.
		 */
		preset?: string;
		/** First day that can be chosen, `YYYY-MM-DD`. */
		min?: string;
		/** Last day that can be chosen, `YYYY-MM-DD`. */
		max?: string;
		/** Offer "Clear", which leaves no period (a filter). */
		clearable?: boolean;
		placeholder?: string;
		size?: ControlSize;
		/** Edge of the control the panel lines up with. */
		align?: 'start' | 'end';
		disabled?: boolean;
		/** Id override when used outside FormField. */
		id?: string;
		/** Accessible name when there is no visible label (FormField). */
		ariaLabel?: string;
	}>(),
	{ presets: () => [], preset: undefined, min: undefined, max: undefined, clearable: false, placeholder: undefined, size: 'md', align: 'start', disabled: false, id: undefined, ariaLabel: undefined },
);

const emit = defineEmits<{
	/** The period changed: the days, and the preset they came from (`''` when picked by hand or cleared). */
	change: [range: DateRangeValue, preset: string];
}>();

const field = useFieldContext();
const uid = `fd-date-range-${useId()}`;
const triggerId = computed(() => props.id ?? field?.id ?? `${uid}-trigger`);
const valueId = `${uid}-value`;
const locale = dateLocale();
const twoMonths = useMediaQuery('(min-width: 1024px)');

// An anchored panel with no width of its own stretches over all the room beside the control.
const panelWidth = computed(() => `${(twoMonths.value ? 52 : 27) + (props.presets.length ? 12 : 0)}rem`);

const open = ref(false);
const from = ref('');
const to = ref('');
const preview = ref('');
const view = ref(new Date());

const activePreset = computed(() => props.preset ?? props.presets.find((preset) => preset.from === model.value.from && preset.to === model.value.to)?.value ?? '');
const presetLabel = computed(() => props.presets.find((preset) => preset.value === activePreset.value)?.label ?? '');

const rangeFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });

const rangeText = computed(() => {
	const start = parseIsoDate(model.value.from);
	const end = parseIsoDate(model.value.to);

	if (!start || !end) {
		return '';
	}

	return model.value.from === model.value.to ? rangeFormat.format(start) : rangeFormat.formatRange(start, end);
});

// Each time the panel opens the draft starts from the value, on the month the period starts in.
watch(open, (value) => {
	if (!value) {
		return;
	}

	from.value = model.value.from;
	to.value = model.value.to;
	preview.value = '';

	const today = isoDate(new Date());

	view.value = addMonths(parseIsoDate(from.value) ?? parseIsoDate(isDayAllowed(today, props.min, props.max) ? today : (props.max ?? props.min)) ?? new Date(), 0);
});

/** First pick starts a period, second ends it — in either order; a third starts over. */
function pick(day: string): void {
	if (!from.value || to.value) {
		from.value = day;
		to.value = '';
	} else if (day < from.value) {
		to.value = from.value;
		from.value = day;
	} else {
		to.value = day;
	}
}

/** A date typed in one of the two fields; an invalid one puts the field back. */
function typed(end: 'from' | 'to', event: Event): void {
	const target = event.target as HTMLInputElement;
	const day = parseDateField(target.value, locale);

	if (day && isDayAllowed(day, props.min, props.max)) {
		const other = end === 'from' ? to.value : from.value;

		// Typing a start after the end (or an end before the start) keeps the two in order.
		[from.value, to.value] = end === 'from' ? (other && day > other ? [other, day] : [day, other]) : other && day < other ? [day, other] : [other, day];
		view.value = addMonths(parseIsoDate(day) as Date, 0);
	}

	target.value = formatDateField(end === 'from' ? from.value : to.value, locale);
}

function commit(range: DateRangeValue, preset: string, close: (restoreFocus?: boolean) => void): void {
	model.value = range;
	emit('change', range, preset);
	close(true);
}

function apply(close: (restoreFocus?: boolean) => void): void {
	const range = { from: from.value, to: to.value };

	commit(range, props.presets.find((preset) => preset.from === range.from && preset.to === range.to)?.value ?? '', close);
}
</script>

<template>
	<Popover v-model:open="open" :align="align" sheet :width="panelWidth" :label="__('Choose a period')" class="fd:w-full" data-fd-component="date-range-picker">
		<template #trigger="{ toggle, attrs }">
			<button
				:id="triggerId"
				type="button"
				v-bind="attrs"
				:disabled="disabled"
				:aria-labelledby="field ? `${field.id}-label ${valueId}` : undefined"
				:aria-invalid="field?.invalid.value || undefined"
				:aria-describedby="field?.describedBy.value"
				:class="[controlBase, controlSizes[size], 'fd:flex fd:cursor-pointer fd:items-center fd:gap-2 fd:text-left']"
				@click="toggle"
			>
				<Icon icon="calendar" :size="18" class="fd:shrink-0 fd:text-ui-muted" />
				<!-- Outside a FormField the name is read from the content: the label, then the period. An aria-label would have to repeat the visible text to the letter. -->
				<span v-if="!field && ariaLabel" class="fd:sr-only">{{ ariaLabel }}:</span>
				<span :id="valueId" class="fd:flex fd:min-w-0 fd:flex-1 fd:items-baseline fd:gap-2">
					<span v-if="presetLabel" class="fd:shrink-0 fd:font-medium">{{ presetLabel }}</span>
					<span v-if="rangeText" :class="['fd:min-w-0 fd:truncate', presetLabel ? 'fd:text-ui-muted' : '']">{{ rangeText }}</span>
					<span v-else-if="!presetLabel" class="fd:min-w-0 fd:truncate fd:text-(--fd-ui-input-placeholder)">{{ placeholder ?? __('Any date') }}</span>
				</span>
				<Icon icon="chevron-down" :size="18" :class="['fd:shrink-0 fd:text-ui-muted fd:transition-transform fd:duration-(--fd-ui-duration)', open ? 'fd:rotate-180' : '']" />
			</button>
		</template>

		<template #default="{ close }">
			<div class="fd:flex fd:flex-col fd:sm:flex-row">
				<!-- On a phone the presets are a row to swipe: a column of ten would push the calendar off the sheet. -->
				<ul v-if="presets.length" class="fd:flex fd:shrink-0 fd:gap-1 fd:relative fd:overflow-x-auto fd:border-ui-border fd:p-2 fd:max-sm:border-b fd:sm:w-48 fd:sm:flex-col fd:sm:overflow-x-visible fd:sm:border-e" :aria-label="__('Ready-made periods')">
					<li v-for="item in presets" :key="item.value" class="fd:shrink-0">
						<button
							type="button"
							:aria-pressed="item.value === activePreset"
							:class="[
								'fd:min-h-10 fd:w-full fd:cursor-pointer fd:rounded-lg fd:px-3 fd:text-left fd:text-theme-sm fd:whitespace-nowrap fd:transition-colors fd:duration-(--fd-ui-duration) fd:focus-visible:outline-2 fd:focus-visible:outline-ui-primary fd:max-sm:min-h-11',
								item.value === activePreset ? 'fd:bg-ui-surface-muted fd:font-medium fd:text-ui-text' : 'fd:text-ui-text fd:hover:bg-ui-surface-muted',
							]"
							@click="commit({ from: item.from, to: item.to }, item.value, close)"
						>
							{{ item.label }}
						</button>
					</li>
				</ul>

				<div class="fd:flex fd:min-w-0 fd:flex-1 fd:flex-col">
					<div class="fd:flex fd:flex-col fd:gap-4 fd:p-4">
						<div class="fd:grid fd:grid-cols-2 fd:gap-4">
							<label class="fd:flex fd:flex-col fd:gap-1.5 fd:text-theme-sm fd:font-medium fd:text-(--fd-ui-input-label)">
								{{ __('Start date') }}
								<input type="text" inputmode="numeric" autocomplete="off" :value="formatDateField(from, locale)" :placeholder="dateFieldPattern(locale)" :class="[controlBase, controlSizes.md, 'fd:font-normal']" @change="typed('from', $event)" />
							</label>
							<label class="fd:flex fd:flex-col fd:gap-1.5 fd:text-theme-sm fd:font-medium fd:text-(--fd-ui-input-label)">
								{{ __('End date') }}
								<input type="text" inputmode="numeric" autocomplete="off" :value="formatDateField(to, locale)" :placeholder="dateFieldPattern(locale)" :class="[controlBase, controlSizes.md, 'fd:font-normal']" @change="typed('to', $event)" />
							</label>
						</div>

						<div class="fd:flex fd:gap-6">
							<Calendar v-model:month="view" class="fd:flex-1" :start="from" :end="to" :preview="preview" :min="min" :max="max" :next="!twoMonths" @pick="pick" @hover="preview = $event" />
							<Calendar
								v-if="twoMonths"
								:month="addMonths(view, 1)"
								class="fd:flex-1"
								:start="from"
								:end="to"
								:preview="preview"
								:min="min"
								:max="max"
								:previous="false"
								@update:month="view = addMonths($event, -1)"
								@pick="pick"
								@hover="preview = $event"
							/>
						</div>
					</div>

					<div class="fd:flex fd:items-center fd:justify-between fd:gap-2 fd:border-t fd:border-ui-border fd:px-4 fd:py-3">
						<Button v-if="clearable" variant="ghost" :disabled="!model.from && !model.to && !from" @click="commit({ from: '', to: '' }, '', close)">{{ __('Clear') }}</Button>
						<span v-else />
						<Button :disabled="!from || !to" @click="apply(close)">{{ __('Apply') }}</Button>
					</div>
				</div>
			</div>
		</template>
	</Popover>
</template>
