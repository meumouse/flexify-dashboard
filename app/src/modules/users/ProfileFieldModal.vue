<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { __ } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Modal from '@/ui/Modal.vue';
import Select from '@/ui/Select.vue';
import Switch from '@/ui/Switch.vue';
import Textarea from '@/ui/Textarea.vue';
import { emptyField, keyFromLabel, optionsFromText, optionsToText, type FieldType, type ProfileField } from './profileFields';

/**
 * The dialog that adds a profile field or changes one. It only hands the field back (`save`): the
 * screen behind it owns the list and the request.
 */

const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{
	/** The field being changed, or `null` to add one. */
	field: ProfileField | null;
	/** Keys other fields already use. */
	takenKeys: string[];
	/** The list is being saved. */
	saving?: boolean;
}>();

const emit = defineEmits<{ save: [field: ProfileField] }>();

const form = reactive({ ...emptyField(), optionsText: '' });
/** The key follows the label until someone types a key of their own. */
const keyTouched = ref(false);

watch(open, (isOpen) => {
	if (isOpen) {
		Object.assign(form, emptyField(), props.field ?? {}, { optionsText: optionsToText(props.field?.options ?? []) });
		keyTouched.value = false;
	}
});

watch(
	() => form.label,
	(label) => {
		if (!props.field && !keyTouched.value) {
			form.key = keyFromLabel(label);
		}
	},
);

const types = computed<{ value: FieldType; label: string }[]>(() => [
	{ value: 'text', label: __('Text') },
	{ value: 'textarea', label: __('Long text') },
	{ value: 'number', label: __('Number') },
	{ value: 'email', label: __('Email') },
	{ value: 'tel', label: __('Phone') },
	{ value: 'url', label: __('Web address') },
	{ value: 'date', label: __('Date') },
	{ value: 'select', label: __('List of options') },
	{ value: 'toggle', label: __('On or off') },
]);

const hasPlaceholder = computed(() => !['date', 'select', 'toggle'].includes(form.type));
const options = computed(() => optionsFromText(form.optionsText));

const keyError = computed(() => {
	if (form.key !== '' && !/^[a-z0-9][a-z0-9_]*$/.test(form.key)) {
		return __('Use lowercase letters, numbers and underscores.');
	}

	return props.takenKeys.includes(form.key) ? __('Another field already uses this key.') : '';
});

const ready = computed(() => form.label.trim() !== '' && form.key !== '' && keyError.value === '' && (form.type !== 'select' || options.value.length > 0));

function submit(): void {
	const { optionsText: _text, ...field } = form;

	emit('save', {
		...field,
		label: field.label.trim(),
		options: field.type === 'select' ? options.value : [],
		placeholder: hasPlaceholder.value ? field.placeholder : '',
		// A switch is on or off: there is no empty answer to refuse.
		required: field.type === 'toggle' ? false : field.required,
	});
}
</script>

<template>
	<Modal v-model:open="open" :title="field ? __('Edit field') : __('Add field')" size="md">
		<form id="fd-profile-field" class="fd:grid fd:gap-4 fd:sm:grid-cols-2" @submit.prevent="ready && submit()">
			<FormField :label="__('Label')" required>
				<Input v-model="form.label" autocomplete="off" />
			</FormField>
			<FormField
				:label="__('Key')"
				:hint="field ? __('The key cannot change: the values already saved are stored under it.') : __('The user meta the value is stored in.')"
				:error="keyError"
				required
			>
				<Input v-model="form.key" autocomplete="off" :disabled="Boolean(field)" @update:model-value="keyTouched = true" />
			</FormField>
			<FormField :label="__('Type')" class="fd:sm:col-span-2">
				<Select v-model="form.type" :options="types" />
			</FormField>
			<FormField v-if="form.type === 'select'" :label="__('Options')" :hint="__('One per line.')" required class="fd:sm:col-span-2">
				<Textarea v-model="form.optionsText" :rows="4" />
			</FormField>
			<FormField :label="__('Hint')" :hint="__('A line under the field, to say what goes in it.')" :class="hasPlaceholder ? '' : 'fd:sm:col-span-2'">
				<Input v-model="form.hint" autocomplete="off" />
			</FormField>
			<FormField v-if="hasPlaceholder" :label="__('Placeholder')">
				<Input v-model="form.placeholder" autocomplete="off" />
			</FormField>
			<FormField v-if="form.type !== 'toggle'" :label="__('Required')" inline class="fd:sm:col-span-2">
				<Switch v-model="form.required" />
			</FormField>
			<FormField :label="__('The user fills it in')" :hint="__('Shown on their own profile and, with Account Genius, in their account. Off, only the staff sees it.')" class="fd:sm:col-span-2">
				<Switch v-model="form.customer" />
			</FormField>
		</form>

		<template #footer>
			<Button variant="outline" @click="open = false">{{ __('Cancel') }}</Button>
			<Button type="submit" form="fd-profile-field" :loading="saving" :disabled="!ready">{{ field ? __('Save changes') : __('Add field') }}</Button>
		</template>
	</Modal>
</template>
