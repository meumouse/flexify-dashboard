<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';
import { __ } from '@/core/i18n';
import { useMediaQuery } from '@/composables/useMediaQuery';
import { addMonths, dateFieldPattern, formatDateField, isDayAllowed, isoDate, parseDateField, parseIsoDate, parseTimeField } from '@/shared/dates/calendar';
import Icon from '@/ui/icons/Icon.vue';
import Button from './Button.vue';
import Calendar from './Calendar.vue';
import Popover from './Popover.vue';
import { dateLocale } from './dates';
import { controlBase, controlSizes, useFieldContext, type ControlSize } from './form';

/**
 * A day, typed or picked from a calendar: what `<input type="date">` is for, drawn by the kit and in
 * the language of the panel.
 *
 * The value is `YYYY-MM-DD`, or `''` for no day. With `time` it is `YYYY-MM-DDTHH:MM`, the shape a
 * `datetime-local` input has. The field takes a date typed in the order of the locale; the calendar
 * opens from the button, from a click on the field and with the down arrow. On a phone the calendar
 * is a bottom sheet and the field does not raise the keyboard.
 */
const model = defineModel<string>({ default: '' });

const props = withDefaults(
	defineProps<{
		/** First day that can be chosen, `YYYY-MM-DD`. */
		min?: string;
		/** Last day that can be chosen, `YYYY-MM-DD`. */
		max?: string;
		/** Also ask for the time of day. */
		time?: boolean;
		size?: ControlSize;
		disabled?: boolean;
		/** Id override when used outside FormField. */
		id?: string;
		/** Accessible name when there is no visible label (FormField). */
		ariaLabel?: string;
	}>(),
	{ min: undefined, max: undefined, time: false, size: 'md', disabled: false, id: undefined, ariaLabel: undefined },
);

const field = useFieldContext();
const inputId = computed(() => props.id ?? field?.id);
const timeId = `fd-date-time-${useId()}`;
const locale = dateLocale();
const phone = useMediaQuery('(max-width: 639px)');

const open = ref(false);
const input = ref<HTMLInputElement | null>(null);

const day = computed(() => model.value.slice(0, 10));
const timeOfDay = computed(() => model.value.slice(11, 16));
const text = computed(() => [formatDateField(day.value, locale), props.time ? timeOfDay.value : ''].filter(Boolean).join(' '));
const today = isoDate(new Date());

const view = ref(new Date());

// Each time the calendar opens it shows the month of the value, not the one it was left on.
watch(open, (value) => {
	if (value) {
		view.value = addMonths(parseIsoDate(day.value) ?? parseIsoDate(isDayAllowed(today, props.min, props.max) ? today : (props.max ?? props.min)) ?? new Date(), 0);
	}
});

function set(nextDay: string, nextTime = timeOfDay.value): void {
	model.value = nextDay === '' ? '' : props.time ? `${nextDay}T${nextTime || '00:00'}` : nextDay;
}

function pick(nextDay: string, close: () => void): void {
	set(nextDay);

	// With a time to set, the calendar stays for it.
	if (!props.time) {
		close();
	}
}

/** What was typed becomes the value, or the field goes back to what it showed. */
function commitText(): void {
	const typed = input.value?.value.trim() ?? '';
	const numbers = typed.match(/\d+/g) ?? [];
	const typedDay = parseDateField(typed, locale);

	if (typed === '') {
		set('');
	} else if (typedDay && isDayAllowed(typedDay, props.min, props.max)) {
		set(typedDay, (props.time && parseTimeField(numbers.slice(3).join(':'))) || timeOfDay.value);
	}

	// The value may not have changed (an invalid date, the same date typed another way): put its text back.
	if (input.value) {
		input.value.value = text.value;
	}
}

function commitTime(event: Event): void {
	const target = event.target as HTMLInputElement;
	const typed = parseTimeField(target.value);

	if (typed && day.value) {
		set(day.value, typed);
	}

	target.value = timeOfDay.value;
}
</script>

<template>
	<Popover v-model:open="open" align="start" sheet width="26rem" :label="__('Choose a date')" class="fd:w-full" data-fd-component="date-picker">
		<template #trigger="{ toggle, attrs }">
			<div class="fd:relative fd:w-full">
				<input
					:id="inputId"
					ref="input"
					type="text"
					autocomplete="off"
					:value="text"
					:placeholder="time ? `${dateFieldPattern(locale)} hh:mm` : dateFieldPattern(locale)"
					:inputmode="phone ? 'none' : 'numeric'"
					:readonly="phone"
					:disabled="disabled"
					:required="field?.required.value || undefined"
					:aria-invalid="field?.invalid.value || undefined"
					:aria-describedby="field?.describedBy.value"
					:aria-label="ariaLabel"
					:class="[controlBase, controlSizes[size], 'fd:pr-10']"
					@change="commitText"
					@click="open = true"
					@keydown.down.prevent="open = true"
				/>
				<button
					type="button"
					v-bind="attrs"
					:disabled="disabled"
					:aria-label="__('Open the calendar')"
					class="fd:absolute fd:right-1 fd:top-1/2 fd:flex fd:size-8 fd:-translate-y-1/2 fd:cursor-pointer fd:items-center fd:justify-center fd:rounded-lg fd:text-ui-muted fd:hover:text-ui-text fd:focus-visible:outline-2 fd:focus-visible:outline-ui-primary fd:disabled:cursor-not-allowed"
					@click="toggle"
				>
					<Icon icon="calendar" :size="18" />
				</button>
			</div>
		</template>

		<template #default="{ close }">
			<div class="fd:flex fd:flex-col fd:gap-3 fd:p-3">
				<Calendar v-model:month="view" :start="day" :end="day" :min="min" :max="max" @pick="pick($event, close)" />

				<div v-if="time" class="fd:flex fd:items-center fd:justify-between fd:gap-3 fd:border-t fd:border-ui-border fd:pt-3">
					<label :for="timeId" class="fd:text-theme-sm fd:font-medium fd:text-(--fd-ui-input-label)">{{ __('Time') }}</label>
					<div class="fd:w-24">
						<input :id="timeId" type="text" inputmode="numeric" autocomplete="off" placeholder="hh:mm" :value="timeOfDay" :disabled="!day" :class="[controlBase, controlSizes.sm, 'fd:text-center']" @change="commitTime" />
					</div>
				</div>

				<div class="fd:flex fd:items-center fd:justify-between fd:gap-2 fd:border-t fd:border-ui-border fd:pt-3">
					<Button v-if="!field?.required.value" variant="ghost" size="sm" :disabled="!model" @click="set(''), close(true)">{{ __('Clear') }}</Button>
					<span v-else />
					<div class="fd:flex fd:items-center fd:gap-2">
						<Button variant="ghost" size="sm" :disabled="!isDayAllowed(today, min, max)" @click="pick(today, () => close(true))">{{ __('Today') }}</Button>
						<Button v-if="time" size="sm" @click="close(true)">{{ __('Done') }}</Button>
					</div>
				</div>
			</div>
		</template>
	</Popover>
</template>
