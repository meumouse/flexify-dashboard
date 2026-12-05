<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import Checkbox from '@/ui/Checkbox.vue';
import ColorPicker from '@/ui/ColorPicker.vue';
import DatePicker from '@/ui/DatePicker.vue';
import EntityPicker from '@/ui/EntityPicker.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import PasswordInput from '@/ui/PasswordInput.vue';
import RadioGroup from '@/ui/RadioGroup.vue';
import Segmented from '@/ui/Segmented.vue';
import Select from '@/ui/Select.vue';
import Slider from '@/ui/Slider.vue';
import Switch from '@/ui/Switch.vue';
import Textarea from '@/ui/Textarea.vue';
import AcfChoicePicker from './AcfChoicePicker.vue';
import AcfLink from './AcfLink.vue';
import AcfMedia from './AcfMedia.vue';
import { CHOICE_TYPES, MEDIA_TYPES, type AcfField, type AcfValue } from './types';

// The rich text editor is most of a screen's weight, and few forms have a field of that type.
const RichText = defineAsyncComponent(() => import('@/ui/RichText.vue'));

/**
 * One field of Advanced Custom Fields, drawn with the kit: a control per type, inside a
 * `FormField` that gives it the label, the instructions and the message of a refused value.
 *
 * Layout fields (tabs, accordions) and groups are not drawn here: they arrange other fields, and
 * `AcfFields` does that.
 */

const model = defineModel<AcfValue>({ default: '' });

const props = defineProps<{
	field: AcfField;
	/** Message under the control, from the route that refused the value. */
	error?: string;
}>();

const INPUT_TYPES = { text: 'text', email: 'email', url: 'url', oembed: 'url', number: 'number', time_picker: 'time' } as const;

const hint = computed(() => htmlToText(props.field.instructions));
const inputType = computed(() => INPUT_TYPES[props.field.type as keyof typeof INPUT_TYPES] ?? 'text');
const number = (value: number | string | undefined) => (value === undefined || value === '' ? undefined : Number(value));

/** The choices, with one that means "none" where the field can be emptied again. */
const options = computed(() => {
	const choices = (props.field.choices ?? []).map((choice) => ({ value: choice.value, label: choice.label, meta: choice.group }));

	return props.field.type === 'select' && Number(props.field.allow_null) ? [{ value: '', label: __('None'), meta: undefined }, ...choices] : choices;
});

const text = computed({
	get: () => (typeof model.value === 'string' ? model.value : ''),
	// `Input` hands a number back for `type="number"`; ACF stores text.
	set: (value: string | number) => (model.value = String(value ?? '')),
});

const list = computed({
	get: () => (Array.isArray(model.value) ? model.value : []),
	set: (value: string[]) => (model.value = value),
});

const checked = computed({
	get: () => model.value === true,
	set: (value: boolean) => (model.value = value),
});

const amount = computed({
	get: () => Number(text.value) || number(props.field.min) || 0,
	set: (value: number) => (model.value = String(value)),
});

/** Tick or untick one choice of a checkbox field. A stored value that is no choice is kept. */
function toggle(value: string, on: boolean): void {
	list.value = on ? [...list.value.filter((item) => item !== value), value] : list.value.filter((item) => item !== value);
}

/** The colour control edits `#rrggbb`: a colour with opacity, or written another way, is edited as text. */
const isHexColor = computed(() => !Number(props.field.enable_opacity) && (text.value === '' || /^#[0-9a-f]{6}$/i.test(text.value)));
</script>

<template>
	<div v-if="field.type === 'message'" class="fd:flex fd:flex-col fd:gap-1" data-fd-component="acf-message" :data-acf-field="field.name">
		<p v-if="field.label" class="fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ field.label }}</p>
		<!-- eslint-disable-next-line vue/no-v-html -- cut down by wp_kses_post on the server (Integrations\ACF\Fields) -->
		<div class="fd:text-theme-sm fd:text-ui-muted fd:[&_a]:text-ui-primary fd:[&_a]:underline" v-html="field.message" />
	</div>

	<FormField v-else-if="field.type === 'true_false'" :label="field.label" :hint="hint || field.message" :error="error" :required="field.required" inline :data-acf-field="field.name">
		<Switch v-model="checked" :disabled="field.disabled" />
	</FormField>

	<FormField v-else-if="field.type === 'checkbox'" group :label="field.label" :hint="hint" :error="error" :required="field.required" :data-acf-field="field.name">
		<div :class="['fd:flex fd:gap-x-6 fd:gap-y-2', field.layout === 'horizontal' ? 'fd:flex-wrap' : 'fd:flex-col']">
			<Checkbox
				v-for="choice in options"
				:key="choice.value"
				:model-value="list.includes(choice.value)"
				:label="choice.label"
				:disabled="field.disabled"
				@update:model-value="toggle(choice.value, $event)"
			/>
		</div>
	</FormField>

	<FormField v-else-if="field.type === 'radio'" group :label="field.label" :hint="hint" :error="error" :required="field.required" :data-acf-field="field.name">
		<RadioGroup v-model="text" :options="options" :inline="field.layout === 'horizontal'" :disabled="field.disabled" />
	</FormField>

	<FormField v-else-if="field.type === 'button_group'" group :label="field.label" :hint="hint" :error="error" :required="field.required" :data-acf-field="field.name">
		<Segmented v-model="text" :options="options" :label="field.label" size="md" />
	</FormField>

	<FormField v-else-if="CHOICE_TYPES.includes(field.type) || MEDIA_TYPES.includes(field.type) || field.type === 'link'" group :label="field.label" :hint="hint" :error="error" :required="field.required" :data-acf-field="field.name">
		<AcfChoicePicker v-if="CHOICE_TYPES.includes(field.type)" v-model="model" :field="field" />
		<AcfMedia v-else-if="MEDIA_TYPES.includes(field.type)" v-model="model" :field="field" />
		<AcfLink v-else v-model="model" :label="field.label" :disabled="field.disabled" />
	</FormField>

	<FormField v-else :label="field.label" :hint="hint" :error="error" :required="field.required" :data-acf-field="field.name">
		<RichText v-if="field.type === 'wysiwyg'" v-model="text" min-height="8rem" />
		<Textarea v-else-if="field.type === 'textarea'" v-model="text" :rows="number(field.rows) ?? 4" :maxlength="number(field.maxlength)" :placeholder="field.placeholder || undefined" :disabled="field.disabled" />
		<PasswordInput v-else-if="field.type === 'password'" v-model="text" autocomplete="new-password" :placeholder="field.placeholder || undefined" :disabled="field.disabled" />
		<Slider v-else-if="field.type === 'range'" v-model="amount" :min="number(field.min) ?? 0" :max="number(field.max) ?? 100" :step="number(field.step) ?? 1" :disabled="field.disabled" />
		<EntityPicker v-else-if="field.type === 'select' && Number(field.multiple)" v-model="list" :options="options" :disabled="field.disabled" />
		<Select v-else-if="field.type === 'select'" v-model="text" :options="options" :placeholder="field.placeholder || undefined" :disabled="field.disabled" />
		<DatePicker v-else-if="field.type === 'date_picker' || field.type === 'date_time_picker'" v-model="text" :time="field.type === 'date_time_picker'" :disabled="field.disabled" />
		<ColorPicker v-else-if="field.type === 'color_picker' && isHexColor" v-model="text" :disabled="field.disabled" />
		<div v-else class="fd:flex fd:items-center fd:gap-2">
			<span v-if="field.prepend" class="fd:shrink-0 fd:text-theme-sm fd:text-ui-muted">{{ field.prepend }}</span>
			<Input
				v-model="text"
				:type="inputType"
				:placeholder="field.placeholder || undefined"
				:maxlength="number(field.maxlength)"
				:min="number(field.min)"
				:max="number(field.max)"
				:step="field.step || undefined"
				:disabled="field.disabled"
				autocomplete="off"
				class="fd:min-w-0 fd:flex-1"
			/>
			<span v-if="field.append" class="fd:shrink-0 fd:text-theme-sm fd:text-ui-muted">{{ field.append }}</span>
		</div>
	</FormField>
</template>
