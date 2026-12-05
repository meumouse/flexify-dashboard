<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { ApiError } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import DynamicField from './DynamicField.vue';
import ProfileSection from './ProfileSection.vue';
import { useAddressFields, useSaveUserAddress, type AddressField, type UserAddress } from './addressesApi';
import { displayValue } from './profileFields';

/**
 * One address of a user: read in a card, edited in a dialog whose fields are the ones the store has
 * for the address's country. Choosing another country brings that country's fields, and keeps what
 * was typed in the ones both have.
 */

const props = defineProps<{
	userId: number;
	address: UserAddress;
}>();

const save = useSaveUserAddress();
const fieldsOf = useAddressFields();
const toasts = useToasts();

const open = ref(false);
/** The fields the dialog shows: the saved address's, until another country is chosen. */
const fields = ref<AddressField[]>(props.address.fields);
const values = reactive<Record<string, string | boolean>>({});
const errors = ref<Record<string, string>>({});

const isBilling = computed(() => props.address.type === 'billing');
const yesNo = { yes: __('Yes'), no: __('No') };

/** WooCommerce hides the label of some fields (the second address line): the placeholder names them. */
const labelOf = (field: AddressField) => field.label || field.placeholder || field.key;

/**
 * A field as the dialog draws it. `required` is left out on purpose: the store's staff may save an
 * address with gaps, which the customer could not, so no field is marked or announced as required.
 */
const drawn = computed(() => fields.value.map((field) => ({ ...field, label: labelOf(field), required: false })));

const items = computed(() =>
	props.address.fields.filter((field) => field.type !== 'hidden').map((field) => ({ label: labelOf(field), value: displayValue(field, field.value, yesNo) })),
);

// The form starts from what is on file each time it opens.
watch(open, (isOpen) => {
	if (isOpen) {
		fields.value = props.address.fields;
		Object.keys(values).forEach((key) => delete values[key]);
		props.address.fields.forEach((field) => (values[field.key] = field.value));
		errors.value = {};
	}
});

/** Another country was chosen: its fields replace the ones shown. */
async function changeCountry(country: string): Promise<void> {
	try {
		const next = await fieldsOf(props.userId, props.address.type, country);

		// The answer of a country that is no longer the chosen one is dropped.
		if (!open.value || next.fields.every((field) => !field.reload || values[field.key] !== country)) {
			return;
		}

		next.fields.forEach((field) => {
			const typed = values[field.key];
			// A state of the previous country is not one of this country's.
			const fits = !field.options.length || field.options.some((option) => option.value === typed);

			if (typed === undefined || !fits) {
				values[field.key] = field.reload ? country : '';
			}
		});

		fields.value = next.fields;
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}

function update(field: AddressField, value: string | boolean): void {
	values[field.key] = value;

	if (field.reload && typeof value === 'string' && value !== '') {
		void changeCountry(value);
	}
}

async function submit(): Promise<void> {
	errors.value = {};

	// Only the fields on screen are sent: the previous country's are not part of this address.
	const shown = Object.fromEntries(fields.value.map((field) => [field.key, values[field.key] ?? '']));

	try {
		await save.mutateAsync({ id: props.userId, type: props.address.type, values: shown });
		open.value = false;
	} catch (error) {
		errors.value = error instanceof ApiError ? error.fields : {};
		toasts.error(errorMessage(error));
	}
}
</script>

<template>
	<ProfileSection
		v-model:open="open"
		:title="isBilling ? __('Billing address') : __('Shipping address')"
		:items="items"
		:edit-title="isBilling ? __('Edit billing address') : __('Edit shipping address')"
		:form-id="`fd-user-address-${address.type}`"
		:saving="save.isLoading.value"
		:data-testid="`user-address-${address.type}`"
		@submit="submit"
	>
		<DynamicField
			v-for="field in drawn"
			:key="field.key"
			:model-value="values[field.key] ?? ''"
			:field="field"
			:error="errors[field.key]"
			:clearable="!field.reload"
			@update:model-value="(value: string | boolean) => update(field, value)"
		/>
	</ProfileSection>
</template>
