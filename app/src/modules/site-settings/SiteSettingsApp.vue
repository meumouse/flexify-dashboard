<script setup lang="ts">
import { computed } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { useUnsavedChanges } from '@/composables/useUnsavedChanges';
import { errorMessage } from '@/core/errors';
import { __, _n, sprintf } from '@/core/i18n';
import SettingsField from '@/modules/settings-schema/SettingsField.vue';
import { SCREEN_SCRIPT_ID, parseScreen } from '@/shared/wp/screen';
import { confirmationsFor, isFieldVisible } from '@/shared/settings/schema';
import { bootJson } from '@/core/boot';
import PageShell from '@/shell/PageShell.vue';
import ActionBar from '@/ui/ActionBar.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Link from '@/ui/Link.vue';
import NavMenu, { type NavMenuItem } from '@/ui/NavMenu.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import { siteSettingsIcon } from './icons';
import PrivacyPanel from './PrivacyPanel.vue';
import { useSiteSettings } from './store';

/**
 * Settings of WordPress (General, Writing, Reading…): the screens across the top, each a page load
 * as in WordPress, and the form of the current one, drawn from the schema the PHP declares.
 */

const settings = useSiteSettings();
const toasts = useToasts();
const confirm = useConfirm();

const classicUrl = parseScreen(bootJson<unknown>(SCREEN_SCRIPT_ID, null)).classicUrl;

const tabs = computed<NavMenuItem[]>(() => settings.boot.tabs.map((tab) => ({ id: tab.id, label: tab.label, href: tab.url, icon: siteSettingsIcon(tab.id) })));
const title = computed(() => settings.boot.tabs.find((tab) => tab.id === settings.boot.screen)?.label ?? __('Settings'));
const pluginFields = computed(() => settings.boot.plugin_fields ?? []);

const groups = computed(() =>
	(settings.boot.schema?.groups ?? [])
		.map((group) => ({ ...group, fields: group.fields.filter((field) => isFieldVisible(field, settings.values)) }))
		.filter((group) => group.fields.length > 0),
);

useUnsavedChanges(() => settings.dirty, { confirmRouteLeave: false });

async function save(): Promise<void> {
	for (const message of confirmationsFor(settings.boot.schema, settings.start, settings.values)) {
		if (!(await confirm({ title: __('Save this change?'), message, confirmLabel: __('Save anyway'), danger: true }))) {
			return;
		}
	}

	try {
		const result = await settings.save();
		const refused = Object.keys(settings.errors).length;

		if (refused) {
			toasts.error(sprintf(_n('%d setting was not saved.', '%d settings were not saved.', refused), refused));
			return;
		}

		toasts.success(__('Settings saved'));

		if (result.reload) {
			window.location.reload();
		}
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}
</script>

<template>
	<PageShell>
		<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
			<PageHeader :title="title" :description="__('Settings of the site, stored by WordPress itself.')" />

			<Card v-if="tabs.length > 1" flush>
				<div class="fd:p-2">
					<NavMenu :items="tabs" :active-id="settings.boot.screen" orientation="horizontal" variant="pills" :label="__('Settings screens')" />
				</div>
			</Card>

			<form class="fd:flex fd:flex-col fd:gap-6" novalidate @submit.prevent="save">
				<Card v-for="group in groups" :key="group.id" :title="group.title || undefined" :description="group.description || undefined" :data-group="group.id">
					<div class="fd:flex fd:flex-col fd:gap-5">
						<SettingsField
							v-for="field in group.fields"
							:key="field.id"
							v-model="settings.values[field.id]"
							:field="field"
							:classic-url="classicUrl"
							:error="settings.errors[field.id]"
						/>
					</div>
				</Card>

				<PrivacyPanel v-if="settings.boot.screen === 'privacy'" />

				<Notice v-if="pluginFields.length" tone="info" :title="__('Added by plugins')" data-testid="plugin-fields">
					{{ sprintf(_n('%d setting a plugin added to this screen is edited on the classic screen:', '%d settings plugins added to this screen are edited on the classic screen:', pluginFields.length), pluginFields.length) }}
					{{ pluginFields.join(', ') }}.
					<Link :href="classicUrl">{{ __('Open the classic screen') }}</Link>
				</Notice>

				<Card>
					<ActionBar>
						<Button variant="outline" :disabled="!settings.dirty || settings.saving" @click="settings.reset()">{{ __('Discard changes') }}</Button>
						<Button type="submit" :loading="settings.saving" :disabled="!settings.dirty">{{ __('Save changes') }}</Button>
					</ActionBar>
				</Card>
			</form>
		</div>
	</PageShell>
</template>
