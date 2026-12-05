<script setup lang="ts">
import { computed } from 'vue';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import ActionBar from '@/ui/ActionBar.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import CopyValue from '@/ui/CopyValue.vue';
import FormField from '@/ui/FormField.vue';
import RadioGroup from '@/ui/RadioGroup.vue';
import { useUnsavedChanges } from '../shared/useUnsavedChanges';
import { useStoreSettings } from './store';

/**
 * Site visibility: live, or "coming soon" for everyone but the team. WooCommerce draws this tab
 * with a React slot and no settings fields, so it has a view of its own over the same options.
 */

const settings = useStoreSettings();
const toasts = useToasts();

const mode = computed({
	get: () => (settings.values.coming_soon ? 'coming-soon' : 'live'),
	set: (value: string) => (settings.values.coming_soon = value === 'coming-soon'),
});

const modes = [
	{ value: 'coming-soon', label: __('Coming soon'), description: __('Visitors see a "coming soon" page while you build the store. You and your team still see the site.') },
	{ value: 'live', label: __('Live'), description: __('The whole site is visible to everyone.') },
];

useUnsavedChanges(() => settings.dirty, __('The changes made to these settings will be lost.'));

async function save(): Promise<void> {
	try {
		const { coming_soon, store_pages_only, private_link } = settings.values;

		await settings.save({ coming_soon, store_pages_only, private_link });
		toasts.success(__('Settings saved'));
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}
</script>

<template>
	<form class="fd:flex fd:flex-col fd:gap-6" novalidate @submit.prevent="save">
		<Card :title="__('Site visibility')" :description="__('Choose who can see the store while it is being set up.')">
			<div class="fd:flex fd:flex-col fd:gap-5">
				<FormField :label="__('Visibility')" group>
					<RadioGroup v-model="mode" :options="modes" />
				</FormField>

				<template v-if="settings.values.coming_soon">
					<Checkbox
						:model-value="settings.values.store_pages_only === true"
						:label="__('Restrict to store pages only')"
						:description="__('Show the coming soon page only on the shop, cart, checkout and account pages.')"
						@update:model-value="settings.values.store_pages_only = $event"
					/>
					<Checkbox
						:model-value="settings.values.private_link === true"
						:label="__('Share a private link')"
						:description="__('People with the link can see the store before it launches.')"
						@update:model-value="settings.values.private_link = $event"
					/>
					<FormField v-if="settings.values.private_link && settings.boot.values?.share_url" :label="__('Private link')">
						<CopyValue :value="String(settings.boot.values.share_url)" />
					</FormField>
				</template>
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
