<script setup lang="ts">
import { computed, ref } from 'vue';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Modal from '@/ui/Modal.vue';
import Segmented from '@/ui/Segmented.vue';
import { isoDate, parseDay } from './cards/shared';

/**
 * The period the dashboard reports on: one of the common spans in one tap, or any pair of days.
 */
const range = defineModel<[Date, Date]>({ required: true });

const PRESETS = [7, 30, 90];

const daysOf = (value: [Date, Date]) => Math.round((value[1].getTime() - value[0].getTime()) / 86_400_000) + 1;
const endsToday = (value: [Date, Date]) => isoDate(value[1]) === isoDate(new Date());

const preset = computed({
	get: () => (endsToday(range.value) && PRESETS.includes(daysOf(range.value)) ? String(daysOf(range.value)) : 'custom'),
	set: (value: string) => {
		if (value === 'custom') {
			customOpen.value = true;

			return;
		}

		const start = new Date();

		start.setDate(start.getDate() - (Number(value) - 1));
		range.value = [start, new Date()];
	},
});

const options = [...PRESETS.map((days) => ({ value: String(days), label: sprintf(__('%d days'), days) })), { value: 'custom', label: __('Custom') }];

const customOpen = ref(false);
const from = ref(isoDate(range.value[0]));
const to = ref(isoDate(range.value[1]));
const today = isoDate(new Date());

function apply(): void {
	const start = parseDay(from.value);
	const end = parseDay(to.value);

	if (start && end) {
		range.value = start <= end ? [start, end] : [end, start];
		customOpen.value = false;
	}
}
</script>

<template>
	<Segmented v-model="preset" :options="options" :label="__('Period')" />

	<Modal v-model:open="customOpen" :title="__('Choose a period')" size="sm">
		<div class="grid gap-4 @md:grid-cols-2">
			<FormField :label="__('From')">
				<Input v-model="from" type="date" :max="today" autofocus />
			</FormField>
			<FormField :label="__('To')">
				<Input v-model="to" type="date" :max="today" />
			</FormField>
		</div>
		<template #footer>
			<Button variant="outline" @click="customOpen = false">{{ __('Cancel') }}</Button>
			<Button @click="apply">{{ __('Apply') }}</Button>
		</template>
	</Modal>
</template>
