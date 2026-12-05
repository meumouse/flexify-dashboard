import { useApi } from '@/core/api';
import { ApiError, query } from '@/core/api/client';
import type { EditablePost, PostImage } from './postForm';

type Term = { id: number; name: string };

/**
 * The requests of the post editor, all on the core routes (`wp/v2/posts`, `tags`, `categories`,
 * `media`). One per editor: it remembers the tags it has seen, so a name typed again is not looked
 * up twice.
 */
export function usePostEditorApi() {
	const { wp } = useApi();
	/** Tag ids by lower-case name: WordPress treats `Vue` and `vue` as the same tag. */
	const tagIds = new Map<string, number>();

	const remember = (term: Term) => tagIds.set(term.name.toLowerCase(), term.id);

	/** The id of a tag by name, creating the tag when the site does not have it. */
	async function tagId(name: string): Promise<number> {
		const known = tagIds.get(name.toLowerCase());

		if (known) {
			return known;
		}

		try {
			const created = await wp.request<Term>('POST', 'tags', { name });

			remember(created);

			return created.id;
		} catch (error) {
			// The tag exists and was not among the ones read: the refusal says which it is.
			const existing = error instanceof ApiError && error.code === 'term_exists' ? Number(error.data.term_id) : 0;

			if (!existing) {
				throw error;
			}

			tagIds.set(name.toLowerCase(), existing);

			return existing;
		}
	}

	return {
		/** A post as its author edits it. */
		load: (id: number) => wp.request<EditablePost>('GET', `posts/${id}${query({ context: 'edit' })}`),

		/** Create the post (`id` 0) or update it. */
		save: (id: number, payload: Record<string, unknown>) => wp.request<EditablePost>('POST', `${id ? `posts/${id}` : 'posts'}${query({ context: 'edit' })}`, payload),

		/** Move the post to the trash. */
		trash: (id: number) => wp.request('DELETE', `posts/${id}`),

		/** The names of a post's tags, in the order of the ids. */
		async tagNames(ids: number[]): Promise<string[]> {
			if (!ids.length) {
				return [];
			}

			const terms = await wp.request<Term[]>('GET', `tags${query({ include: ids.join(','), per_page: 100, _fields: 'id,name' })}`);

			terms.forEach(remember);

			return ids.map((id) => terms.find((term) => term.id === id)?.name ?? '').filter(Boolean);
		},

		/**
		 * The ids of tags by name, one request after the other: two names that differ only in case
		 * would race to create the same tag.
		 */
		async tagsByName(names: string[]): Promise<number[]> {
			const ids: number[] = [];

			for (const name of names) {
				ids.push(await tagId(name));
			}

			return [...new Set(ids)];
		},

		/** A new category, at the top level. */
		createCategory: (name: string) => wp.request<Term>('POST', 'categories', { name }),

		/** The featured image of a post, or `null` when the file is gone. */
		async image(id: number): Promise<PostImage | null> {
			if (!id) {
				return null;
			}

			try {
				const media = await wp.request<{ id: number; source_url: string; alt_text: string; media_details?: { sizes?: Record<string, { source_url: string }> } }>(
					'GET',
					`media/${id}${query({ _fields: 'id,source_url,alt_text,media_details' })}`,
				);

				return { id: media.id, src: media.media_details?.sizes?.medium_large?.source_url ?? media.source_url, alt: media.alt_text };
			} catch {
				return null;
			}
		},
	};
}
