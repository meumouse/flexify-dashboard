import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { computed, ref, watch } from 'vue';
import { liveBootJson } from '@/core/boot';
import { useApi } from '@/core/api';
import { __ } from '@/core/i18n';
import { useSessionStore } from '@/stores/session';

/**
 * What waits for the user's attention: the notices WordPress and the site's plugins printed on this
 * screen, and the announcements the site published through the plugin.
 */

/** A notice WordPress printed on this screen. `WpNotices` (PHP) captures the `admin_notices` actions. */
export type WpNotice = {
	id: string;
	type: 'success' | 'error' | 'warning' | 'info';
	dismissible: boolean;
	/** The notice's own markup, minus the wrapper. */
	html: string;
};

/** An announcement published as a `flexify-dashboard-notices` post. */
export type AdminNotice = {
	id: number;
	date?: string;
	title?: { rendered?: string };
	content?: { rendered?: string };
	meta?: {
		notice_type?: 'info' | 'success' | 'warning' | 'error';
		/** `bar` also shows it across the top of every screen. */
		display?: 'panel' | 'bar';
		dismissible?: boolean;
		roles?: { type: string; id?: number; value?: string }[];
		seen_by?: number[];
	};
};

export const NOTICES_SCRIPT_ID = 'fd-admin-notices';

/**
 * A plugin's notice, made readable to a screen reader where its author left gaps: an image without
 * `alt` is announced by its file name, so it becomes decorative; a button or link with nothing to
 * read takes its `title`, or "Dismiss" when its class says that is what it does. A control whose
 * purpose cannot be told is left as it is, rather than given a name that could be wrong.
 */
export function accessibleNoticeHtml(html: string): string {
	const holder = document.createElement('template');

	holder.innerHTML = html;

	for (const image of holder.content.querySelectorAll('img:not([alt])')) {
		image.setAttribute('alt', '');
	}

	for (const control of holder.content.querySelectorAll('button, a[href], [role="button"]')) {
		const named =
			control.textContent?.trim() ||
			control.getAttribute('aria-label')?.trim() ||
			control.hasAttribute('aria-labelledby') ||
			[...control.querySelectorAll('img[alt], svg[aria-label]')].some((child) => (child.getAttribute('alt') ?? child.getAttribute('aria-label') ?? '').trim());

		if (named) {
			continue;
		}

		const title = control.getAttribute('title')?.trim();

		if (title) {
			control.setAttribute('aria-label', title);
		} else if (/dismiss|close/i.test(control.getAttribute('class') ?? '')) {
			control.setAttribute('aria-label', __('Dismiss'));
		}
	}

	return holder.innerHTML;
}

/**
 * The WordPress notices of the screen on the page, minus the empty ones some plugins print.
 * Dismissals last for this view of the screen: another screen brings its own notices.
 */
export function useWpNotices() {
	const printed = liveBootJson<WpNotice[]>(NOTICES_SCRIPT_ID, []);
	const all = computed(() =>
		printed.value.filter((notice) => notice.html.replace(/<[^>]*>/g, '').trim() !== '').map((notice) => ({ ...notice, html: accessibleNoticeHtml(notice.html) })),
	);
	const dismissed = ref<string[]>([]);
	const notices = computed(() => all.value.filter((notice) => !dismissed.value.includes(notice.id)));

	// Ids are positions in the request that printed them, so they mean nothing on the next screen.
	watch(printed, () => (dismissed.value = []));

	return { notices, dismiss: (id: string) => (dismissed.value = [...dismissed.value, id]) };
}

/** A PHP fatal error WooCommerce logged, with how many times the same one happened. */
export type FatalError = {
	id: string;
	message: string;
	/** Where it was raised, relative to the site's folder; empty when the log does not say. */
	file: string;
	line: number;
	count: number;
	/** When it last happened, ISO 8601. */
	last: string;
};

const FATAL_ERRORS_KEY = ['fatal-errors'];

/**
 * The fatal errors in WooCommerce's log that this user has not dismissed, for who manages the store.
 * Without WooCommerce, or without that capability, nothing is asked and the list is empty.
 *
 * Dismissing is all at once and per user: the errors stay in the log, on the status screen.
 */
export function useFatalErrors() {
	const session = useSessionStore();
	const { panel } = useApi();
	const cache = useQueryCache();
	const allowed = session.isPluginActive('woocommerce/woocommerce.php') && session.can('manage_woocommerce');

	const query = useQuery({
		key: FATAL_ERRORS_KEY,
		staleTime: 60_000,
		enabled: allowed,
		query: () => panel.request<FatalError[]>('GET', 'woocommerce/fatal-errors', undefined, { priority: 'low' }),
	});

	const dismissal = useMutation({
		mutation: () => panel.request('POST', 'woocommerce/fatal-errors/dismiss'),
		onSuccess: () => cache.setQueryData<FatalError[]>(FATAL_ERRORS_KEY, []),
	});

	return {
		errors: computed(() => query.data.value ?? []),
		dismiss: () => dismissal.mutateAsync(),
		dismissing: dismissal.isLoading,
		/** The log files of the errors, on the store's status screen. */
		logsUrl: `${session.urls.admin}admin.php?page=wc-status&tab=logs`,
	};
}

const KEY = ['admin-notices'];

/**
 * The announcements that apply to this user: published, aimed at one of their roles (or at
 * everyone), and not yet dismissed by them. The panel and the announcement bar share the query, so a
 * dismissal in either disappears from both.
 */
export function useAdminNotices() {
	const session = useSessionStore();
	const { wp, panel } = useApi();
	const cache = useQueryCache();

	const query = useQuery({
		key: KEY,
		staleTime: 60_000,
		query: () => wp.request<AdminNotice[]>('GET', 'flexify-dashboard-notices?status=publish&per_page=100', undefined, { priority: 'low' }),
	});

	const appliesToUser = (notice: AdminNotice): boolean => {
		if ((notice.meta?.seen_by ?? []).includes(session.user.id)) {
			return false;
		}

		const roles = notice.meta?.roles ?? [];

		return !roles.length || roles.some((rule) => (rule.type === 'user' && Number(rule.id) === session.user.id) || (rule.type === 'role' && session.user.roles.includes(String(rule.value))));
	};

	const dismissal = useMutation({
		mutation: (notice: AdminNotice) => panel.request<{ seen_by?: number[] }>('POST', 'notices/seen', { notice_id: notice.id }),
		onSuccess: (response, notice) => {
			const seenBy = response?.seen_by ?? [...(notice.meta?.seen_by ?? []), session.user.id];

			cache.setQueryData<AdminNotice[]>(KEY, (cache.getQueryData<AdminNotice[]>(KEY) ?? []).map((entry) => (entry.id === notice.id ? { ...entry, meta: { ...entry.meta, seen_by: seenBy } } : entry)));
		},
	});

	return {
		notices: computed(() => (query.data.value ?? []).filter(appliesToUser)),
		loading: query.isLoading,
		dismiss: (notice: AdminNotice) => dismissal.mutateAsync(notice),
		dismissing: computed(() => (dismissal.isLoading.value ? (dismissal.variables.value?.id ?? null) : null)),
	};
}
