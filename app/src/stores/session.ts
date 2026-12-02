import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { bootData } from '@/core/boot';

/**
 * The signed-in user and the site, as the page was rendered: who they are, what they may do and
 * where things live. Read from the boot data, so no screen asks the server for it.
 */
export const useSessionStore = defineStore('session', () => {
	const data = bootData();

	const user = ref({
		id: data.userId,
		name: data.currentUser?.display_name || data.userName,
		email: data.userEmail,
		roles: data.userRoles,
		avatar: data.currentUser?.avatar ?? '',
	});

	const capabilities = computed<Record<string, boolean>>(() => data.currentUser?.allcaps ?? {});

	const urls = {
		admin: data.adminUrl,
		site: data.siteUrl,
		login: data.loginUrl,
		plugin: data.pluginBase,
	};

	const rest = {
		/** REST root, e.g. https://site.test/wp-json/ */
		root: data.restBase,
		nonce: data.restNonce,
	};

	/**
	 * Whether the user has a capability. Without the capability map (an older page), only
	 * `manage_options` can be answered, from the flag the page always prints.
	 *
	 * @param capability e.g. `edit_posts`, `manage_woocommerce`.
	 */
	function can(capability: string): boolean {
		if (capabilities.value[capability] !== undefined) {
			return capabilities.value[capability] === true;
		}

		return capability === 'manage_options' && data.canManageOptions;
	}

	const activePlugins = new Set((data.activePlugins ?? []).flatMap((plugin) => [plugin.path, plugin.slug]));

	/**
	 * Whether a plugin is active, by main file (`woocommerce/woocommerce.php`) or folder slug.
	 *
	 * @param plugin Main file path or slug.
	 */
	function isPluginActive(plugin: string): boolean {
		return activePlugins.has(plugin);
	}

	return { user, urls, rest, settings: data.settings, can, isPluginActive };
});
