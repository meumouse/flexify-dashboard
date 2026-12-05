<script setup lang="ts">
import { __ } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import DescriptionList, { type DescriptionItem } from '@/ui/DescriptionList.vue';
import Modal from '@/ui/Modal.vue';

/**
 * One part of a profile, the way TailAdmin's profile page shows it: what is on file is read in a
 * card, and "Edit" opens the form in a dialog. The part owns its fields and its request; this is
 * only the frame the parts share.
 */

/** The dialog is open. The part closes it once its save went through. */
const open = defineModel<boolean>('open', { default: false });

defineProps<{
	/** Title of the card. */
	title: string;
	/** What is on file, as label and value pairs. */
	items: DescriptionItem[];
	/** Title of the dialog ("Edit personal information"). */
	editTitle: string;
	/** Line under the dialog's title. */
	editDescription?: string;
	/** Id of the form: the save button is outside it, in the dialog's footer. */
	formId: string;
	/** The part is being saved. */
	saving?: boolean;
}>();

defineEmits<{
	/** The form was submitted. */
	submit: [];
}>();
</script>

<template>
	<Card :title="title" data-fd-component="profile-section">
		<template #actions>
			<slot name="actions" />
			<Button variant="outline" size="sm" icon="edit" class="fd:max-sm:h-11" @click="open = true">{{ __('Edit') }}</Button>
		</template>

		<!-- The list goes to two columns by the width of the card, not of the window. -->
		<div class="fd:@container">
			<DescriptionList :items="items" :columns="2" />
		</div>

		<Modal v-model:open="open" :title="editTitle" :description="editDescription" size="lg">
			<form :id="formId" class="fd:grid fd:gap-4 fd:sm:grid-cols-2" novalidate @submit.prevent="$emit('submit')">
				<slot />
			</form>

			<template #footer>
				<Button variant="outline" @click="open = false">{{ __('Cancel') }}</Button>
				<Button type="submit" :form="formId" icon="save" :loading="saving">{{ __('Save changes') }}</Button>
			</template>
		</Modal>
	</Card>
</template>
