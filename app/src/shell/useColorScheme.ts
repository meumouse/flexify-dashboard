import { computed, ref, watchEffect } from 'vue';
import { useSessionStore } from '@/stores/session';

/**
 * The light/dark preference of the signed-in user, and the `.dark` class it puts on the page.
 *
 * Kept in this browser under the key and event the React shell used (`uipc_theme`,
 * `flexify-dashboard-theme-update`), so a screen still in React follows a change made here and the
 * other way round, and the theme script (apps/js/Theme.js) applies it before the first paint.
 */

export type ColorScheme = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'uipc_theme';
const EVENT = 'flexify-dashboard-theme-update';

const readPreference = (): ColorScheme => {
	try {
		const stored = window.localStorage.getItem(STORAGE_KEY);

		return stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'system';
	} catch {
		return 'system';
	}
};

const darkQuery = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-color-scheme: dark)') : undefined;

// One state for the whole page: the top bar, the palette and the tab bar read the same preference.
const preference = ref<ColorScheme>(typeof window !== 'undefined' ? readPreference() : 'system');
const systemDark = ref(darkQuery?.matches ?? false);
let listening = false;

function listen(): void {
	if (listening || typeof window === 'undefined') {
		return;
	}

	listening = true;
	darkQuery?.addEventListener('change', () => (systemDark.value = darkQuery.matches));
	document.addEventListener(EVENT, (event) => {
		const detail = (event as CustomEvent<ColorScheme>).detail;

		if (detail && detail !== preference.value) {
			preference.value = detail;
		}
	});
}

/**
 * The colour scheme, and a way to change it.
 *
 * The site can pin everyone to one scheme (`force_global_theme`); then `forced` is set, the
 * preference is ignored and the shell offers no toggle.
 */
export function useColorScheme() {
	listen();

	const session = useSessionStore();
	const setting = (session.settings as { force_global_theme?: string | false }).force_global_theme;
	const forced = setting && setting !== 'off' ? (setting as 'light' | 'dark') : null;

	const isDark = computed(() => (forced ? forced === 'dark' : preference.value === 'dark' || (preference.value === 'system' && systemDark.value)));

	function setColorScheme(next: ColorScheme): void {
		preference.value = next;

		try {
			window.localStorage.setItem(STORAGE_KEY, next);
		} catch {
			// The choice then lasts for this visit only.
		}

		document.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
	}

	return { isDark, preference, forced, setColorScheme };
}

/** Keep the `.dark` class of `<html>` and `<body>` in step with the scheme. Called once, by the shell. */
export function applyColorScheme(): void {
	const { isDark } = useColorScheme();

	watchEffect(() => {
		document.body.classList.toggle('dark', isDark.value);
		document.documentElement.classList.toggle('dark', isDark.value);
		document.documentElement.style.colorScheme = isDark.value ? 'dark' : 'light';
	});
}
