import type { ScreenLayouts } from './screenLayout';

/**
 * Data printed by the plugin into the admin page script tags.
 */

export type PluginSettings = Record<string, unknown> & {
	force_global_theme?: string | false;
	remote_sites?: Array<{ url: string; username?: string; app_password?: string }>;
};

/** The `current-user` attribute of #fd-script (App\Plugin): WP_User fields under their own names. */
export type CurrentUser = {
	ID?: number;
	display_name?: string;
	user_email?: string;
	/** @deprecated Never printed; kept for the legacy React tree. Use `ID`. */
	id?: number;
	/** @deprecated Never printed; kept for the legacy React tree. Use `display_name`. */
	name?: string;
	/** @deprecated Never printed; kept for the legacy React tree. Use `user_email`. */
	email?: string;
	avatar?: string;
	roles?: string[];
	allcaps?: Record<string, boolean>;
};

/** An active plugin, from the `active-plugins` attribute of #fd-script. */
export type ActivePlugin = { path: string; slug: string; name: string };

export type WpData = {
	/** Plugin folder URL, used to build icon and asset paths */
	pluginBase: string;
	/** REST root, e.g. https://site.test/wp-json/ */
	restBase: string;
	restNonce: string;
	adminUrl: string;
	loginUrl: string;
	siteUrl: string;
	userId: number;
	userName: string;
	userEmail: string;
	userRoles: string[];
	canManageOptions: boolean;
	currentUser: CurrentUser | null;
	settings: PluginSettings;
	/** Every active plugin, by main file path (`woocommerce/woocommerce.php`) and folder slug. */
	activePlugins?: ActivePlugin[];
	/** How this user arranged the cards of each screen (`order`, `product`…), from the `screen-layout` attribute. */
	screenLayout?: ScreenLayouts;
	/** Extra payload printed by page specific script tags */
	page: Record<string, unknown>;
};

export type RestListResult<T> = {
	data: T[];
	totalItems: number;
	totalPages: number;
};
