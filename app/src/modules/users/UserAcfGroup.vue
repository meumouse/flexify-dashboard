<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ApiError } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import AcfFields from '@/modules/acf/AcfFields.vue';
import { useSaveAcf } from '@/modules/acf/api';
import { provideAcfContext } from '@/modules/acf/context';
import type { AcfGroup, AcfRefs, AcfValues } from '@/modules/acf/types';
import { cloneValues, payloadOf, summaryOf } from '@/modules/acf/values';
import ProfileSection from './ProfileSection.vue';

/**
 * One field group Advanced Custom Fields adds to a profile, as a part of it: what is stored is
 * read in a card, and "Edit" opens the group's form in a dialog. Each group saves its own fields.
 */

const props = defineProps<{
	userId: number;
	group: AcfGroup;
	/** What is stored for the fields of every group of the user. */
	values: AcfValues;
	/** What the stored ids point at, by field key. */
	refs?: AcfRefs;
}>();

provideAcfContext(
	() => ({ object: 'user', id: props.userId }),
	() => props.refs,
);

const save = useSaveAcf();
const toasts = useToasts();

const open = ref(false);
const draft = ref<AcfValues>({});
const errors = ref<Record<string, string>>({});

// The form starts from what is on file each time it opens.
watch(open, (isOpen) => {
	if (isOpen) {
		draft.value = cloneValues(props.values);
		errors.value = {};
	}
});

const items = computed(() => summaryOf(props.group.fields, props.values, { yes: __('Yes'), no: __('No') }, props.refs));

async function submit(): Promise<void> {
	errors.value = {};

	try {
		await save.mutateAsync({ target: { object: 'user', id: props.userId }, values: payloadOf(props.group.fields, draft.value) });
		toasts.success(__('User updated'));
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
		:title="group.title"
		:items="items"
		:edit-title="sprintf(/* translators: %s: name of a group of fields */ __('Edit %s'), group.title)"
		:edit-description="group.description || undefined"
		:form-id="`fd-user-acf-${group.key}`"
		:saving="save.isLoading.value"
		data-testid="user-acf-group"
		:data-acf-group="group.key"
		@submit="submit"
	>
		<AcfFields v-model="draft" :fields="group.fields" :errors="errors" class="fd:sm:col-span-2" />
	</ProfileSection>
</template>
