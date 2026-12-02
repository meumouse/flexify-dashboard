import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { useApi } from '@/core/api';
import type { FieldErrors } from '@/core/api/client';
import { bootJson } from '@/core/boot';
import { changedFields, initialValues, valuesToSave, type SettingsSchema, type SettingsValues } from '@/shared/settings/schema';

/** Id of the JSON block `SiteSettingsPage::get_boot_json()` prints next to the mount point. */
export const SITE_SETTINGS_BOOT_ID = 'fd-site-settings-page-data';

/** A settings screen of WordPress, as the page prints it and the route answers it. */
export interface SiteSettingsBoot {
	/** `general`, `writing`, `reading`… */
	screen: string;
	tabs: { id: string; label: string; url: string }[];
	schema: SettingsSchema | null;
	/** Titles of what plugins added to the native screen, which the panel cannot draw. Page only. */
	plugin_fields?: string[];
	/** The privacy policy page, on the privacy screen; null when none is set. */
	privacy_page?: PrivacyPage | null;
	/** Policy texts WordPress and the plugins suggest, on the privacy screen. Page only. */
	privacy_guide?: { source: string; content: string }[];
}

/** The page chosen as the privacy policy. */
export interface PrivacyPage {
	id: number;
	title: string;
	/** `publish`, `draft`… */
	status: string;
	/** '' when the user may not edit it. */
	edit_url: string;
	view_url: string;
}

/** What a save answers: the screen as stored now, and what WordPress refused. */
export interface SiteSettingsSaved extends SiteSettingsBoot {
	errors: FieldErrors | [];
	/** The page must load again for the change to show (the language). */
	reload: boolean;
}

// Values are plain JSON (they came from a JSON block), and `structuredClone` refuses a reactive proxy.
const copy = (values: SettingsValues): SettingsValues => JSON.parse(JSON.stringify(values)) as SettingsValues;

const EMPTY: SiteSettingsBoot = { screen: 'general', tabs: [], schema: null, plugin_fields: [] };

/**
 * The settings screen on the page: its schema, the form's values and the save.
 *
 * A save answers with the screen as WordPress stored it, which replaces schema and values: what is
 * on screen afterwards is what the site has, not what was typed. A refused field keeps the stored
 * value and gets its message.
 */
export const useSiteSettings = defineStore('site-settings', () => {
	const { panel } = useApi();

	const boot = ref<SiteSettingsBoot>(bootJson(SITE_SETTINGS_BOOT_ID, EMPTY));
	const start = ref<SettingsValues>(initialValues(boot.value.schema));
	const values = ref<SettingsValues>(copy(start.value));
	const saving = ref(false);
	const errors = ref<FieldErrors>({});

	const dirty = computed(() => changedFields(boot.value.schema, start.value, values.value).length > 0);

	async function save(): Promise<SiteSettingsSaved> {
		saving.value = true;

		try {
			const result = await panel.request<SiteSettingsSaved>('POST', `site-settings/${boot.value.screen}`, { values: valuesToSave(boot.value.schema, values.value) });

			// PHP encodes an empty map as a list.
			errors.value = Array.isArray(result.errors) ? {} : result.errors;
			show(result);

			return result;
		} finally {
			saving.value = false;
		}
	}

	/** Replace what is on screen with what the server answered; what only the page knows is kept. */
	function show(answer: SiteSettingsBoot): void {
		boot.value = { ...boot.value, schema: answer.schema, tabs: answer.tabs, privacy_page: answer.privacy_page };
		start.value = initialValues(answer.schema);
		values.value = copy(start.value);
	}

	/** Create the privacy policy page from WordPress's template; it becomes the chosen page. */
	async function createPrivacyPage(): Promise<void> {
		saving.value = true;

		try {
			show(await panel.request<SiteSettingsBoot>('POST', 'site-settings/privacy/page'));
		} finally {
			saving.value = false;
		}
	}

	/** Put the form back to where it started. */
	function reset(): void {
		values.value = copy(start.value);
		errors.value = {};
	}

	return { boot, start, values, saving, errors, dirty, save, reset, createPrivacyPage };
});
