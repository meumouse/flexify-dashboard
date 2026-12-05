<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { ApiError } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import DynamicField from './DynamicField.vue';
import ProfileSection from './ProfileSection.vue';
import { useSaveUserFields } from './fieldsApi';
import { displayValue, valuesOf, type ProfileFieldValue } from './profileFields';

/**
 * The fields the site adds to a profile, with this user's values. Saved apart from the personal
 * information above it: they are another route, with a message of its own for each field it refuses.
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

const open = ref(false);
const values = reactive<Record<string, string | boolean>>({});
const errors = ref<Record<string, string>>({});

// The form starts from what is on file each time it opens.
watch(open, (isOpen) => {
	if (isOpen) {
		Object.keys(values).forEach((key) => delete values[key]);
		Object.assign(values, valuesOf(props.fields));
		errors.value = {};
	}
});

const yesNo = { yes: __('Yes'), no: __('No') };
const items = computed(() => props.fields.map((field) => ({ label: field.label, value: displayValue(field, field.value, yesNo) })));

async function submit(): Promise<void> {
	errors.value = {};

	try {
		await save.mutateAsync({ id: props.userId, values: { ...values } });
		open.value = false;
	} catch (error) {
		errors.value = error instanceof ApiError ? error.fields : {};
		toasts.error(errorMessage(error));
	}
}
</script>

<template>
	<Card v-if="!fields.length" :title="__('Additional information')" data-testid="user-custom-fields">
		<EmptyState icon="list" :title="__('No profile fields yet')" :description="__('Add what the site needs to know about its users: a document number, a birth date, a company.')">
			<Button icon="plus" to="/fields">{{ __('Add field') }}</Button>
		</EmptyState>
	</Card>
	<ProfileSection
		v-else
		v-model:open="open"
		:title="__('Additional information')"
		:items="items"
		:edit-title="__('Edit additional information')"
		form-id="fd-user-fields"
		:saving="save.isLoading.value"
		data-testid="user-custom-fields"
		@submit="submit"
	>
		<template v-if="canManage" #actions>
			<Button variant="outline" size="sm" icon="list" to="/fields" class="fd:max-sm:h-11">{{ __('Manage fields') }}</Button>
		</template>

		<!-- A list that is not required can be emptied again. -->
		<DynamicField v-for="field in fields" :key="field.key" v-model="values[field.key]" :field="field" :error="errors[field.key]" :clearable="!field.required" />
	</ProfileSection>
</template>
