import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { postAdminAjax } from '@/core/api/ajax';
import { bootJson } from '@/core/boot';
import { changedFields, initialValues, type SettingsBoot, type SettingsSaveResult, type SettingsValues } from '@/shared/woo/settings';

/** Id of the JSON block `SettingsPage::get_boot_json()` prints next to the mount point. */
export const SETTINGS_BOOT_ID = 'fd-store-settings-page-data';

const EMPTY: SettingsBoot = { tab: 'general', section: '', view: '', tabs: [], sections: [], schema: null, values: null, classic_url: '', ajax_url: '', nonce: '' };

/**
 * The settings section on screen: what the page printed, the form's values and the save.
 *
 * A save answers with the section as WooCommerce stored it, which replaces both the schema and the
 * values: what is on screen afterwards is what the store has, not what was typed.
 */
export const useStoreSettings = defineStore('woo-settings', () => {
	const boot = ref<SettingsBoot>(bootJson(SETTINGS_BOOT_ID, EMPTY));
	const start = ref<SettingsValues>(startValues(boot.value));
	const values = ref<SettingsValues>(structuredClone(start.value));
	const saving = ref(false);
	const errors = ref<string[]>([]);

	const changed = computed(() => (boot.value.schema ? changedFields(boot.value.schema, start.value, values.value) : JSON.stringify(start.value) !== JSON.stringify(values.value) ? ['*'] : []));
	const dirty = computed(() => changed.value.length > 0);

	/**
	 * Send the section to WooCommerce's own save.
	 *
	 * @param payload The values to send; the schema form sends `valuesToSave()`, a view its own.
	 */
	async function save(payload: SettingsValues): Promise<SettingsSaveResult> {
		saving.value = true;

		try {
			const result = await postAdminAjax<SettingsSaveResult>(boot.value.ajax_url, 'flexify_dashboard_wc_settings_save', boot.value.nonce, {
				tab: boot.value.tab,
				section: boot.value.section,
				values: payload,
			});

			errors.value = result.errors ?? [];
			boot.value = { ...boot.value, schema: result.schema, values: result.values, nonce: result.nonce || boot.value.nonce };
			start.value = startValues(boot.value);
			values.value = structuredClone(start.value);

			return result;
		} finally {
			saving.value = false;
		}
	}

	/** Put the form back to where it started. */
	function reset(): void {
		values.value = structuredClone(start.value);
	}

	return { boot, values, saving, errors, changed, dirty, save, reset };
});

function startValues(boot: SettingsBoot): SettingsValues {
	return boot.schema ? initialValues(boot.schema) : { ...(boot.values ?? {}) };
}
