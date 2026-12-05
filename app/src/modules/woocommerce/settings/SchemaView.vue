<script setup lang="ts">
import { computed } from 'vue';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import ActionBar from '@/ui/ActionBar.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Notice from '@/ui/Notice.vue';
import { isSavedField } from '@/shared/settings/schema';
import { isFieldVisible, valuesToSave } from '@/shared/woo/settings';
import { settingsControl } from '@/modules/settings-schema/fields/registry';
import { useUnsavedChanges } from '../shared/useUnsavedChanges';
import SettingsField from '@/modules/settings-schema/SettingsField.vue';
import { useStoreSettings } from './store';

/**
 * A settings section drawn from WooCommerce's schema: one card per group, the fields that apply to
 * the current values, and a save that goes through WooCommerce's own.
 */

const settings = useStoreSettings();
const toasts = useToasts();

const groups = computed(() =>
	(settings.boot.schema?.groups ?? [])
		// A field WooCommerce does not save with the section (tax classes, kept elsewhere) is not
		// drawn as an input: it would look editable and drop what was typed.
		.map((group) => ({
			...group,
			fields: group.fields.filter((field) => isFieldVisible(field, settings.values) && (isSavedField(field) || field.type === 'info' || settingsControl(field.type)?.display)),
		}))
		.filter((group) => group.fields.length > 0),
);

useUnsavedChanges(() => settings.dirty, __('The changes made to these settings will be lost.'));

async function save(): Promise<void> {
	try {
		const result = await settings.save(valuesToSave(settings.boot.schema, settings.values));

		if (!result.errors.length) {
			toasts.success(__('Settings saved'));
		}
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}
</script>

<template>
	<form class="fd:flex fd:flex-col fd:gap-6" novalidate @submit.prevent="save">
		<Notice v-for="error in settings.errors" :key="error" tone="error">{{ error }}</Notice>

		<Card v-for="group in groups" :key="group.id" :title="group.title || undefined" :description="group.description ? group.description.replace(/<[^>]+>/g, '') : undefined">
			<div class="fd:flex fd:flex-col fd:gap-5">
				<SettingsField
					v-for="field in group.fields"
					:key="field.id"
					v-model="settings.values[field.id]"
					:field="field"
					:classic-url="settings.boot.classic_url"
				/>
			</div>
		</Card>

		<Card>
			<ActionBar>
				<Button variant="outline" :disabled="!settings.dirty || settings.saving" @click="settings.reset()">{{ __('Discard changes') }}</Button>
				<Button type="submit" :loading="settings.saving" :disabled="!settings.dirty">{{ __('Save changes') }}</Button>
			</ActionBar>
		</Card>
	</form>
</template>
