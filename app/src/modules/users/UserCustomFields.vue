<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { ApiError } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import { useUnsavedChanges } from '@/composables/useUnsavedChanges';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import DatePicker from '@/ui/DatePicker.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Select from '@/ui/Select.vue';
import Switch from '@/ui/Switch.vue';
import Textarea from '@/ui/Textarea.vue';
import { useSaveUserFields } from './fieldsApi';
import { valuesOf, type ProfileFieldValue } from './profileFields';

/**
 * The fields the site adds to a profile, with this user's values. Saved apart from the profile
 * above it: they are another route, with a message of its own for each field it refuses.
 */

const props = defineProps<{
	userId: number;
	fields: ProfileFieldValue[];
	/**
	 * The viewer decides which fields a profile has: the card links to where that is done, and is
	 * shown with no fields at all, since nothing else on this page says they can exist.
	 */
	canManage?: boolean;
}>();

const save = useSaveUserFields();
const toasts = useToasts();

const values = reactive<Record<string, string | boolean>>(valuesOf(props.fields));
const errors = ref<Record<string, string>>({});

// A save (or a change to which fields exist) brings the fields again: the form follows them.
watch(
	() => props.fields,
	(fields) => {
		Object.keys(values).forEach((key) => delete values[key]);
		Object.assign(values, valuesOf(fields));
	},
);

const dirty = computed(() => JSON.stringify(values) !== JSON.stringify(valuesOf(props.fields)));

useUnsavedChanges(dirty, { confirmRouteLeave: false });

/** A list that is not required can be emptied again, so it offers a choice that means "none". */
const optionsOf = (field: ProfileFieldValue) => (field.required ? field.options : [{ value: '', label: __('None') }, ...field.options]);

/** The value of a field as text; a toggle is the only one that is not. */
const textOf = (key: string) => String(values[key] ?? '');

/** `Input` hands a number back for `type="number"`; the route stores text. */
function setText(key: string, value: string | number): void {
	values[key] = String(value ?? '');
}

async function submit(): Promise<void> {
	errors.value = {};

	try {
		await save.mutateAsync({ id: props.userId, values: { ...values } });
	} catch (error) {
		errors.value = error instanceof ApiError ? error.fields : {};
		toasts.error(errorMessage(error));
	}
}
</script>

<template>
	<Card :title="__('Additional information')" data-testid="user-custom-fields">
		<template v-if="canManage && fields.length" #actions>
			<Button variant="outline" size="sm" icon="list" to="/fields">{{ __('Manage fields') }}</Button>
		</template>

		<EmptyState v-if="!fields.length" icon="list" :title="__('No profile fields yet')" :description="__('Add what the site needs to know about its users: a document number, a birth date, a company.')">
			<Button icon="plus" to="/fields">{{ __('Add field') }}</Button>
		</EmptyState>
		<form v-else id="fd-user-fields" class="fd:grid fd:gap-4 fd:sm:grid-cols-2" novalidate @submit.prevent="dirty && submit()">
			<template v-for="field in fields" :key="field.key">
				<!-- A field drawn in a row has no room for its hint, so a switch with one is stacked. -->
				<FormField v-if="field.type === 'toggle'" :label="field.label" :hint="field.hint" :error="errors[field.key]" :inline="!field.hint" class="fd:sm:col-span-2">
					<Switch :model-value="values[field.key] === true" @update:model-value="(checked: boolean) => (values[field.key] = checked)" />
				</FormField>
				<FormField v-else :label="field.label" :hint="field.hint" :error="errors[field.key]" :required="field.required" :class="field.type === 'textarea' ? 'fd:sm:col-span-2' : ''">
					<Textarea v-if="field.type === 'textarea'" :model-value="textOf(field.key)" @update:model-value="(value: string | number) => setText(field.key, value)" :placeholder="field.placeholder || undefined" :rows="3" />
					<DatePicker v-else-if="field.type === 'date'" :model-value="textOf(field.key)" @update:model-value="(value: string | number) => setText(field.key, value)" />
					<Select v-else-if="field.type === 'select'" :model-value="textOf(field.key)" @update:model-value="(value: string | number) => setText(field.key, value)" :options="optionsOf(field)" />
					<Input v-else :model-value="textOf(field.key)" @update:model-value="(value: string | number) => setText(field.key, value)" :type="field.type" :placeholder="field.placeholder || undefined" autocomplete="off" />
				</FormField>
			</template>
		</form>

		<template v-if="fields.length" #footer>
			<Button type="submit" form="fd-user-fields" icon="save" :loading="save.isLoading.value" :disabled="!dirty" class="fd:max-sm:h-11 fd:max-sm:w-full">{{ __('Save changes') }}</Button>
		</template>
	</Card>
</template>
