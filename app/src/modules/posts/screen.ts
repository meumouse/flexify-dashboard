import { bootData } from '@/core/boot';
import type { PostStatus, PostTypeObject } from './types';

/**
 * What the PHP page printed about the post type this screen lists, on `#fd-posts-script` (statuses,
 * taxonomies) and `#fd-script` (post types). Read once; the entry reads the page tag first.
 */
export interface PostsScreen {
	postType: PostTypeObject;
	/** Pages are a tree: parents and children, title order. */
	hierarchical: boolean;
	statuses: PostStatus[];
	supportsCategories: boolean;
	supportsTags: boolean;
	/** Posts of this type are written in the panel's editor (`#/new`, `#/edit/<id>`). */
	modernEditor: boolean;
}

/** The selector of the page tag, which the entry reads first. */
export const PAGE_TAG = '#fd-posts-script';

/**
 * The screen's context.
 *
 * @param search The page's query string (`?post_type=page`); the current one by default.
 */
export function postsScreen(search = typeof window === 'undefined' ? '' : window.location.search): PostsScreen {
	const page = bootData(PAGE_TAG).page;
	const types = (page.postTypes ?? {}) as Record<string, PostTypeObject>;
	const requested = new URLSearchParams(search).get('post_type') ?? 'post';
	const postType = types[requested] ?? (requested === 'post' ? types.post : undefined) ?? { name: requested, rest_base: requested === 'post' ? 'posts' : requested === 'page' ? 'pages' : requested };

	return {
		postType,
		hierarchical: postType.name === 'page',
		statuses: (page.postStatuses as PostStatus[] | undefined) ?? [],
		supportsCategories: page.supportsCategories === true,
		supportsTags: page.supportsTags === true,
		modernEditor: page.modernEditor === true,
	};
}
