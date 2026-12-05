import { __ } from '@/core/i18n';

/**
 * The arithmetic of the post editor, apart from how the post is fetched or drawn: what a post
 * becomes on the form, what the form sends back, and what the editor cannot keep.
 */

/** A blog post as `wp/v2/posts/<id>?context=edit` answers. */
export type EditablePost = {
	id: number;
	link: string;
	status: string;
	/** Site time, `YYYY-MM-DDTHH:MM:SS`. */
	date: string;
	modified: string;
	slug: string;
	author: number;
	title: { raw: string };
	content: { raw: string; block_version?: number };
	excerpt: { raw: string };
	/** The stored content with its paragraphs written out (`Rest\PostEditorContent`). */
	flexify_editor_content?: string;
	featured_media: number;
	categories?: number[];
	tags?: number[];
	sticky?: boolean;
	comment_status?: string;
	meta?: Record<string, unknown>;
};

/** The featured image, as much of it as the editor draws. */
export type PostImage = { id: number; src: string; alt: string };

/** Every field of the editor. */
export interface PostForm {
	title: string;
	content: string;
	excerpt: string;
	status: string;
	slug: string;
	/** Site time, `YYYY-MM-DDTHH:MM`; empty while the post takes the moment it is published. */
	date: string;
	/** A user id, as the select holds it. */
	author: string;
	featured: PostImage | null;
	categories: number[];
	/** Tag names, comma separated: a tag that does not exist yet is created on save. */
	tags: string;
	sticky: boolean;
	comments: boolean;
	seoTitle: string;
	seoDescription: string;
	canonical: string;
}

export type PostFormErrors = Partial<Record<'title', string>>;

/** The meta keys `Rest\PostEditorMeta` registers, by form field. */
const SEO_META = { seoTitle: 'fd_meta_title', seoDescription: 'fd_meta_description', canonical: 'fd_canonical_url' } as const;

/** Statuses a visitor may already see, or will without another save. */
const LIVE = ['publish', 'future', 'private'];

/**
 * What the rich text editor keeps. Anything else in a post is dropped when it is saved from here.
 * Shortcodes are text and pass through.
 */
const KEPT_TAGS = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'del', 'strike', 'code', 'pre', 'ul', 'ol', 'li', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a', 'img', 'span', 'hr']);

/**
 * The form of a post that does not exist yet.
 *
 * @param authorId The user writing it.
 */
export function emptyPostForm(authorId: number): PostForm {
	return {
		title: '',
		content: '',
		excerpt: '',
		status: 'draft',
		slug: '',
		date: '',
		author: authorId ? String(authorId) : '',
		featured: null,
		categories: [],
		tags: '',
		sticky: false,
		comments: true,
		seoTitle: '',
		seoDescription: '',
		canonical: '',
	};
}

/** Whether a status is one a visitor may see, now or on its date. */
export function isLive(status: string): boolean {
	return LIVE.includes(status);
}

/**
 * Whether the post has no date of its own yet. WordPress stores one on every post, and on a draft it
 * only follows the last save: the same test the block editor makes.
 */
export function hasFloatingDate(post: Pick<EditablePost, 'status' | 'date' | 'modified'>): boolean {
	return !isLive(post.status) && post.date === post.modified;
}

/**
 * A post on the form.
 *
 * @param post The post in the edit context.
 * @param tagNames The names of its tags, in the order of `post.tags`.
 * @param featured Its featured image, already read.
 */
export function postToForm(post: EditablePost, tagNames: string[] = [], featured: PostImage | null = null): PostForm {
	const meta = post.meta ?? {};
	const text = (key: string) => (typeof meta[key] === 'string' ? (meta[key] as string) : '');

	return {
		title: post.title.raw,
		content: post.flexify_editor_content ?? post.content.raw,
		excerpt: post.excerpt.raw,
		status: post.status,
		slug: post.slug,
		date: hasFloatingDate(post) ? '' : post.date.slice(0, 16),
		author: String(post.author),
		featured,
		categories: post.categories ?? [],
		tags: tagNames.join(', '),
		sticky: post.sticky === true,
		comments: post.comment_status !== 'closed',
		seoTitle: text(SEO_META.seoTitle),
		seoDescription: text(SEO_META.seoDescription),
		canonical: text(SEO_META.canonical),
	};
}

/** Whether HTML has nothing a reader would see: the editor's empty state is `<p></p>`. */
export function isEmptyHtml(html: string): boolean {
	return !/<img\b|<hr\b/i.test(html) && html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim() === '';
}

/** The names in a comma separated list, once each (whatever the case), in the order written. */
export function splitTags(text: string): string[] {
	const seen = new Set<string>();

	return text
		.split(',')
		.map((name) => name.trim())
		.filter((name) => {
			const key = name.toLowerCase();

			if (!name || seen.has(key)) {
				return false;
			}

			seen.add(key);

			return true;
		});
}

/**
 * What the editor would drop from a post's content, as the names a person can look for: tags it has
 * no place for (`table`, `iframe`…) and HTML comments (`<!--more-->`).
 */
export function unsupportedMarkup(html: string): string[] {
	const found = new Set<string>();

	if (html.includes('<!--')) {
		found.add('<!-- -->');
	}

	for (const [, name] of html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<([a-z][a-z0-9-]*)/gi)) {
		if (!KEPT_TAGS.has(name.toLowerCase())) {
			found.add(name.toLowerCase());
		}
	}

	return [...found];
}

/** WordPress refuses a post with no title, content or excerpt; say it before the request does. */
export function validatePostForm(form: PostForm): PostFormErrors {
	return form.title.trim() || !isEmptyHtml(form.content) || form.excerpt.trim() ? {} : { title: __('Write a title or some content first.') };
}

/**
 * The status the main button saves with: a post already scheduled or private stays so, and who
 * cannot publish sends the post for review.
 */
export function publishStatus(status: string, canPublish: boolean): string {
	if (!canPublish) {
		return 'pending';
	}

	return status === 'private' || status === 'future' ? status : 'publish';
}

/** The status "Save draft" saves with: a post waiting for review keeps waiting. */
export function draftStatus(status: string): string {
	return status === 'pending' ? 'pending' : 'draft';
}

/**
 * What the form sends to `wp/v2/posts`.
 *
 * @param form The form.
 * @param options.status The status this save asks for.
 * @param options.tags The ids of the form's tags, already resolved.
 * @param options.saved The form as the server last had it, or `null` for a post that is new: what
 *   WordPress decides by itself on a new post (slug, discussion) is not sent then, and the date is
 *   only sent when it changed, so a draft does not get a fixed date by being saved.
 */
export function postPayload(form: PostForm, options: { status: string; tags: number[]; saved: PostForm | null }): Record<string, unknown> {
	const { status, tags, saved } = options;
	const payload: Record<string, unknown> = {
		title: form.title.trim(),
		content: isEmptyHtml(form.content) ? '' : form.content,
		excerpt: form.excerpt,
		status,
		featured_media: form.featured?.id ?? 0,
		categories: form.categories,
		tags,
		sticky: form.sticky,
		meta: { [SEO_META.seoTitle]: form.seoTitle.trim(), [SEO_META.seoDescription]: form.seoDescription.trim(), [SEO_META.canonical]: form.canonical.trim() },
	};

	if (form.author) {
		payload.author = Number(form.author);
	}

	if (form.date !== (saved?.date ?? '')) {
		// `null` hands the date back to WordPress: the post takes the moment it is published.
		payload.date = form.date ? `${form.date}:00` : null;
	}

	if (saved) {
		payload.slug = form.slug.trim();
		payload.comment_status = form.comments ? 'open' : 'closed';
	}

	return payload;
}
