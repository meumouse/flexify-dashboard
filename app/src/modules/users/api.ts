import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { toValue, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { query } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import { refreshQueries } from '@/core/queries';

/**
 * The people with an account on the site, through the core REST routes, plus the role list the
 * plugin publishes because core does not.
 */

/** A user as `wp/v2/users?context=edit` returns it. */
export interface User {
	id: number;
	name: string;
	slug: string;
	email: string;
	/** Top-level in `context=edit`: core does not expose them as REST meta. */
	first_name?: string;
	last_name?: string;
	url: string;
	description: string;
	link: string;
	roles: string[];
	registered_date: string;
	avatar_urls?: Record<string, string>;
	meta?: Record<string, unknown>;
	/** The language the user reads the admin in (`context=edit`); '' follows the site. */
	locale?: string;
	/** Their phone in E.164 form (`context=edit`), kept in the `user_phone` meta; '' when none. */
	phone?: string;
}

/** A role, by the slug WordPress stores and the name people read. */
export interface Role {
	slug: string;
	name: string;
}

/** The filters of the users list, as the address holds them. */
export interface UsersParams {
	role: string;
	search: string;
	page: number;
	per_page: number;
	orderby: string;
	order: string;
}

/** The active sessions of one user (`flexify-dashboard/v1/users/{id}/sessions`). */
export interface Sessions {
	count: number;
	last_login: string | null;
}

/** One role as `flexify-dashboard/v1/user-roles` lists it. */
type RoleRow = { value?: string; label?: string; slug?: string; name?: string };

/**
 * The roles of the site, as `{ slug, name }`. The endpoint lists `{ value, label }` rows (older
 * versions answered with a map or with `{ slug, name }`); every shape comes out the same.
 */
export function useRoles() {
	const { panel } = useApi();

	return useQuery({
		key: ['user-roles'],
		staleTime: 300_000,
		query: async ({ signal }) => {
			const result = await panel.request<{ roles?: Record<string, { name: string }> | RoleRow[] } | RoleRow[]>('GET', 'user-roles', undefined, { signal });
			const roles = Array.isArray(result) ? result : (result?.roles ?? []);

			if (!Array.isArray(roles)) {
				return Object.entries(roles).map(([slug, role]) => ({ slug, name: role.name }));
			}

			return roles.map((row) => {
				const slug = row.value ?? row.slug ?? '';

				return { slug, name: row.label ?? row.name ?? slug };
			});
		},
	});
}

/**
 * One page of users. The page on screen stays while the next one loads, so the list does not
 * blink between pages.
 *
 * @param params The filters.
 */
export function useUserList(params: MaybeRefOrGetter<UsersParams>) {
	const { wp } = useApi();

	return useQuery({
		key: () => ['users', toValue(params)] as never,
		placeholderData: (previous) => previous,
		query: () => {
			const { role, search, page, per_page, order, orderby } = toValue(params);

			return wp.requestPage<User>(`users${query({ context: 'edit', page, per_page, search, order, orderby, roles: role === 'all' ? undefined : role })}`);
		},
	});
}

/**
 * One user, with what only `context=edit` gives (email, roles, registration date).
 *
 * @param id The user, or `null` while there is none.
 */
export function useUser(id: MaybeRefOrGetter<number | null>) {
	const { wp } = useApi();

	return useQuery({
		key: () => ['user', toValue(id)] as never,
		enabled: () => Boolean(toValue(id)),
		query: ({ signal }) => wp.request<User>('GET', `users/${toValue(id)}?context=edit`, undefined, { signal }),
	});
}

/** What adding, changing and removing users share: the toasts, and the lists to read again after. */
export function useUserMutations() {
	const { wp } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	const refresh = () => {
		refreshQueries(cache, ['users']);
		refreshQueries(cache, ['user']);
	};

	const create = useMutation({
		mutation: (data: Record<string, unknown>) => wp.request<User>('POST', 'users?context=edit', data),
		onSuccess: () => {
			toasts.success(__('User created'));
			refresh();
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});

	const save = useMutation({
		mutation: ({ id, data }: { id: number; data: Record<string, unknown>; message?: string }) => wp.request<User>('POST', `users/${id}?context=edit`, data),
		onSuccess: (_user, { message }) => {
			toasts.success(message ?? __('User updated'));
			refresh();
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});

	/**
	 * Core has no batch route for users, so a bulk action is one request per user. They run in
	 * sequence — a hundred parallel writes is what takes a shared host down — and one failure does
	 * not stop the others.
	 */
	const bulk = useMutation({
		mutation: async ({ ids, action }: { ids: number[]; message: string; action: (id: number) => Promise<unknown> }) => {
			let failed = 0;

			for (const id of ids) {
				try {
					await action(id);
				} catch {
					failed += 1;
				}
			}

			return failed;
		},
		onSuccess: (failed, { message }) => {
			if (failed) {
				toasts.error(__('Some users could not be updated.'));
			} else {
				toasts.success(message);
			}

			refresh();
		},
		onError: (error) => toasts.error(errorMessage(error)),
	});

	/**
	 * Deleting a user asks what becomes of what they wrote. `reassign` hands it to someone else;
	 * without it WordPress refuses rather than quietly deleting their posts too, so "delete it too"
	 * has to be said with `reassign=false`.
	 *
	 * @param reassign Who inherits the content, or `null` to delete it with them.
	 */
	const remove = (reassign: number | null) => (id: number) => wp.request('DELETE', `users/${id}${query({ force: true, reassign: reassign ?? 'false' })}`);

	return { create, save, bulk, remove, refresh };
}
