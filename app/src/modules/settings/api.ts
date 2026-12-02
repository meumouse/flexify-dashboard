import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { useApi } from '@/core/api';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import { fromStored, settingsToSave, type Settings } from './schema';
import { refreshQueries } from '@/core/queries';

/**
 * Server data of the settings screen: the option itself, through the core settings route, and the
 * routes of the settings that are small screens of their own (licence, Google, plugins).
 */

/** Cache keys, so a mutation invalidates exactly what it changed. */
export const settingsKeys = {
	settings: ['plugin-settings'],
	licence: ['licence'],
	analytics: ['ga-status'],
	properties: ['ga-properties'],
	plugins: ['settings-plugins'],
};

/** The plugin settings as stored. */
export function useStoredSettings() {
	const { wp } = useApi();

	return useQuery({
		key: settingsKeys.settings,
		query: async ({ signal }) => {
			const result = await wp.request<{ flexify_dashboard_settings?: Settings }>('GET', 'settings', undefined, { signal });

			return fromStored(result?.flexify_dashboard_settings);
		},
	});
}

/** Save the whole draft; the values other endpoints own are left out. */
export function useSaveSettings() {
	const { wp } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	return useMutation({
		mutation: (settings: Settings) => wp.request('POST', 'settings', { flexify_dashboard_settings: settingsToSave(settings) }),
		onSuccess: () => {
			toasts.success(__('Settings saved'));
			refreshQueries(cache, settingsKeys.settings);
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});
}

/** Put every setting back to how the plugin ships. */
export function useResetSettings() {
	const { panel } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	return useMutation({
		mutation: () => panel.request('POST', 'settings/reset'),
		onSuccess: () => {
			toasts.success(__('Settings reset'));
			refreshQueries(cache, settingsKeys.settings);
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});
}

/** What `license/status` says about the licence. */
export interface LicenceStatus {
	license_key?: string;
	status?: string;
	type?: string;
	expires?: string;
	is_dev?: boolean;
	features?: string[];
}

/** The licence of this site. */
export function useLicence() {
	const { panel } = useApi();

	return useQuery({
		key: settingsKeys.licence,
		query: ({ signal }) => panel.request<LicenceStatus>('GET', 'license/status', undefined, { signal }),
	});
}

/** Activate a key, or deactivate the one in use. */
export function useLicenceAction() {
	const { panel } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	return useMutation({
		mutation: ({ route, licenseKey }: { route: 'activate' | 'deactivate'; licenseKey?: string }) =>
			panel.request<LicenceStatus>('POST', `license/${route}`, licenseKey ? { license_key: licenseKey } : {}),
		onSuccess: (_result, { route }) => {
			toasts.success(route === 'activate' ? __('Licence activated') : __('Licence deactivated'));
			refreshQueries(cache, settingsKeys.licence);
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});
}

/** What `google-analytics/status` says. */
export interface AnalyticsStatus {
	connected?: boolean;
	property_id?: string;
	account?: string;
}

/** A Google Analytics property, in the shapes the route has answered with. */
export interface AnalyticsProperty {
	id?: string;
	property_id?: string;
	displayName?: string;
	name?: string;
}

/** Whether Google Analytics is connected. */
export function useAnalyticsStatus() {
	const { panel } = useApi();

	return useQuery({
		key: settingsKeys.analytics,
		query: ({ signal }) => panel.request<AnalyticsStatus>('GET', 'google-analytics/status', undefined, { signal }),
	});
}

/**
 * The properties the connected account can read; asked for only once connected.
 *
 * @param enabled Whether the account is connected.
 */
export function useAnalyticsProperties(enabled: () => boolean) {
	const { panel } = useApi();

	return useQuery({
		key: settingsKeys.properties,
		enabled,
		query: async ({ signal }) => {
			const result = await panel.request<{ properties?: AnalyticsProperty[] } | AnalyticsProperty[]>('GET', 'google-analytics/properties', undefined, { signal });

			return Array.isArray(result) ? result : (result?.properties ?? []);
		},
	});
}

/** Connect with a service-account key, choose a property, or disconnect. */
export function useAnalyticsActions() {
	const { panel } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	const refresh = () => {
		refreshQueries(cache, settingsKeys.analytics);
		refreshQueries(cache, settingsKeys.properties);
	};

	const fail = (error: unknown) => toasts.error(errorMessage(error));

	const connect = useMutation({
		mutation: (credentials: string) => panel.request('POST', 'google-analytics/credentials', { credentials }),
		onSuccess: () => {
			toasts.success(__('Connected to Google Analytics'));
			refresh();
		},
		onError: fail,
	});

	const chooseProperty = useMutation({
		mutation: (propertyId: string) => panel.request('POST', 'google-analytics/property', { property_id: propertyId }),
		onSuccess: () => {
			toasts.success(__('Property chosen'));
			refresh();
		},
		onError: fail,
	});

	const disconnect = useMutation({
		mutation: () => panel.request('POST', 'google-analytics/disconnect'),
		onSuccess: () => {
			toasts.success(__('Disconnected'));
			refresh();
		},
		onError: fail,
	});

	return { connect, chooseProperty, disconnect };
}

/** Save the reCAPTCHA keys; the secret is kept by the server, encrypted. */
export function useSaveRecaptcha() {
	const { panel } = useApi();
	const toasts = useToasts();

	return useMutation({
		mutation: (keys: { site_key: string; secret_key: string }) => panel.request('POST', 'google-recaptcha/credentials', keys),
		onSuccess: () => toasts.success(__('reCAPTCHA keys saved')),
		onError: (error) => toasts.error(errorMessage(error)),
	});
}

/** An installed plugin, as `flexify-dashboard/v1/plugins` lists it. */
export interface InstalledPlugin {
	Name: string;
	slug: string;
}

/** The installed plugins, for the settings that pick some of them. */
export function useInstalledPlugins() {
	const { panel } = useApi();

	return useQuery({
		key: settingsKeys.plugins,
		staleTime: 300_000,
		query: async ({ signal }) => {
			const result = await panel.request<{ plugins?: Record<string, InstalledPlugin> }>('GET', 'plugins', undefined, { signal });

			return Object.values(result?.plugins ?? {});
		},
	});
}
