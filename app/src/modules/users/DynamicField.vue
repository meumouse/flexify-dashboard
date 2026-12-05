<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import DatePicker from '@/ui/DatePicker.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Select from '@/ui/Select.vue';
import Switch from '@/ui/Switch.vue';
import Textarea from '@/ui/Textarea.vue';
import type { FormFieldShape } from './profileFields';

/**
 * A field the screen does not know ahead of time, drawn from its definition: the profile fields the
 * site adds, and the address fields WooCommerce and its extensions define. One control per type,
 * always a component of the kit.
 */

const model = defineModel<string | boolean>({ default: '' });

const props = defineProps<{
	field: FormFieldShape;
	/** Message under the control, from the route that refused the value. */
	error?: string;
	/** A list can be emptied again: it offers a choice that means "none". */
	clearable?: boolean;
}>();

const INPUT_TYPES = ['text', 'email', 'tel', 'url', 'number'] as const;

const isSwitch = computed(() => props.field.type === 'toggle' || props.field.type === 'checkbox');
const isList = computed(() => props.field.type === 'select' || props.field.type === 'radio');
const inputType = computed(() => INPUT_TYPES.find((type) => type === props.field.type) ?? 'text');
const options = computed(() => (props.clearable ? [{ value: '', label: __('None') }, ...props.field.options] : props.field.options));

const text = computed({
	get: () => (typeof model.value === 'boolean' ? '' : String(model.value ?? '')),
	// `Input` hands a number back for `type="number"`; the routes store text.
	set: (value: string | number) => (model.value = String(value ?? '')),
});

const checked = computed({
	get: () => model.value === true || model.value === '1',
	set: (value: boolean) => (model.value = value),
});
</script>

<template>
	<!-- A field drawn in a row has no room for its hint, so a switch with one is stacked. -->
	<FormField v-if="isSwitch" :label="field.label" :hint="field.hint" :error="error" :inline="!field.hint" class="fd:sm:col-span-2">
		<Switch v-model="checked" />
	</FormField>
	<FormField
		v-else-if="field.type !== 'hidden'"
		:label="field.label"
		:hint="field.hint"
		:error="error"
		:required="field.required"
		:class="field.type === 'textarea' || field.width === 'full' ? 'fd:sm:col-span-2' : ''"
	>
		<Textarea v-if="field.type === 'textarea'" v-model="text" :placeholder="field.placeholder || undefined" :rows="3" />
		<DatePicker v-else-if="field.type === 'date'" v-model="text" />
		<Select v-else-if="isList" v-model="text" :options="options" />
		<Input v-else v-model="text" :type="inputType" :placeholder="field.placeholder || undefined" autocomplete="off" />
	</FormField>
</template>
