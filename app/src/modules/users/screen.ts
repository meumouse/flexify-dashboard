import { bootJson } from '@/core/boot';

/** Id of the JSON block `CustomUsersPage::get_boot_json()` prints next to the mount point. */
export const USERS_BOOT_ID = 'fd-users-page-data';

/** What the users page says about itself. */
export interface UsersScreen {
	/** The page is `profile.php`: the current user's own profile, with no list behind it. */
	profile: boolean;
	/** Id of the current user. */
	me: number;
	/** Languages a user can read the admin in; '' is the site's own. */
	locales: { value: string; label: string }[];
	/** Whether application passwords work on this site (they need HTTPS). */
	app_passwords: boolean;
	/** Whether a plugin echoes fields into the native profile form, which is not drawn here. */
	plugin_fields: boolean;
	/** Country a phone field opens on (ISO code): the site's. */
	default_country: string;
}

const EMPTY: UsersScreen = { profile: false, me: 0, locales: [], app_passwords: false, plugin_fields: false, default_country: '' };

/** The users page as the PHP printed it. */
export function usersScreen(): UsersScreen {
	return bootJson<UsersScreen>(USERS_BOOT_ID, EMPTY);
}
