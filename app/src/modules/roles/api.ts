import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { toValue, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import { refreshQueries } from '@/core/queries';

/**
 * Roles and what they are allowed to do, through the plugin's `role-editor` routes: core has no REST
 * for roles.
 */

/** A role in the list. */
export interface RoleSummary {
	slug: string;
	name: string;
	user_count?: number;
	capability_count?: number;
	is_default?: boolean;
}

/** A role with every capability it has. */
export interface RoleDetail {
	slug: string;
	name: string;
	capabilities: string[];
	user_count?: number;
	is_default?: boolean;
}

/** Every capability the site knows, flat and grouped. */
export interface Capabilities {
	all: string[];
	grouped: Record<string, string[]>;
}

/** The roles of the site, with how many people have each one. */
export function useRoleList() {
	const { panel } = useApi();

	return useQuery({
		key: ['roles'],
		query: async ({ signal }) => {
			const result = await panel.request<{ roles?: RoleSummary[] } | RoleSummary[]>('GET', 'user-roles', undefined, { signal });

			return Array.isArray(result) ? result : (result?.roles ?? []);
		},
	});
}

/**
 * One role.
 *
 * @param slug The role, or `null` while there is none.
 */
export function useRole(slug: MaybeRefOrGetter<string | null>) {
	const { panel } = useApi();

	return useQuery({
		key: () => ['role', toValue(slug) ?? ''],
		enabled: () => Boolean(toValue(slug)),
		query: ({ signal }) => panel.request<RoleDetail>('GET', `role-editor/role/${toValue(slug)}`, undefined, { signal }),
	});
}

/** Every capability of the site. It changes only when a plugin is added, so it is kept a while. */
export function useCapabilities() {
	const { panel } = useApi();

	return useQuery({
		key: ['capabilities'],
		staleTime: 300_000,
		query: ({ signal }) => panel.request<Capabilities>('GET', 'role-editor/capabilities', undefined, { signal }),
	});
}

/** Changing roles. Each one reports what happened and makes the role lists read themselves again. */
export function useRoleMutations() {
	const { panel } = useApi();
	const toasts = useToasts();
	const cache = useQueryCache();

	const refresh = () => {
		refreshQueries(cache, ['roles']);
		refreshQueries(cache, ['role']);
		refreshQueries(cache, ['user-roles']);
	};

	const done = (message: string) => ({
		onSuccess: () => {
			toasts.success(message);
			refresh();
		},
		onError: (error: unknown) => toasts.error(errorMessage(error)),
	});

	/** The whole list the role should end up with: the route replaces, it does not add. */
	const saveCapabilities = useMutation({
		mutation: ({ slug, capabilities }: { slug: string; capabilities: string[] }) => panel.request('POST', `role-editor/role/${slug}`, { capabilities }),
		...done(__('Role updated')),
	});

	const rename = useMutation({
		mutation: ({ slug, name }: { slug: string; name: string }) => panel.request('POST', `role-editor/role/${slug}/name`, { name }),
		...done(__('Role renamed')),
	});

	const create = useMutation({
		mutation: ({ name, slug }: { name: string; slug: string }) => panel.request<RoleDetail>('POST', 'role-editor/roles', { name, slug, capabilities: [] }),
		...done(__('Role created')),
	});

	const remove = useMutation({
		mutation: (slug: string) => panel.request('DELETE', `role-editor/role/${slug}`),
		...done(__('Role deleted')),
	});

	return { saveCapabilities, rename, create, remove };
}
