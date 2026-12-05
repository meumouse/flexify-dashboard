import { describe, expect, it } from 'vitest';
import {
	draftStatus,
	emptyPostForm,
	hasFloatingDate,
	isEmptyHtml,
	postPayload,
	postToForm,
	publishStatus,
	splitTags,
	unsupportedMarkup,
	validatePostForm,
	type EditablePost,
} from './postForm';

const post = (patch: Partial<EditablePost> = {}): EditablePost => ({
	id: 7,
	link: 'https://site.test/?p=7',
	status: 'draft',
	date: '2026-12-05T10:00:00',
	modified: '2026-12-05T10:00:00',
	slug: 'hello',
	author: 3,
	title: { raw: 'Hello' },
	content: { raw: 'One\n\nTwo', block_version: 0 },
	excerpt: { raw: '' },
	flexify_editor_content: '<p>One</p>\n<p>Two</p>',
	featured_media: 0,
	categories: [1],
	tags: [4, 5],
	sticky: false,
	comment_status: 'open',
	meta: { fd_meta_title: 'SEO title', fd_meta_description: '', fd_canonical_url: '' },
	...patch,
});

describe('postToForm', () => {
	it('takes the content with paragraphs, not the stored text', () => {
		expect(postToForm(post()).content).toBe('<p>One</p>\n<p>Two</p>');
	});

	it('falls back to the stored text when the field is missing', () => {
		expect(postToForm(post({ flexify_editor_content: undefined })).content).toBe('One\n\nTwo');
	});

	it('leaves the date empty on a draft that only has the date of its last save', () => {
		expect(postToForm(post()).date).toBe('');
	});

	it('keeps the date a draft was given, and the date of a published post', () => {
		expect(postToForm(post({ modified: '2026-12-06T08:00:00' })).date).toBe('2026-12-05T10:00');
		expect(postToForm(post({ status: 'publish' })).date).toBe('2026-12-05T10:00');
	});

	it('reads tags, the image, discussion and the SEO meta', () => {
		const form = postToForm(post({ comment_status: 'closed' }), ['news', 'vue'], { id: 9, src: 'a.png', alt: '' });

		expect(form.tags).toBe('news, vue');
		expect(form.featured?.id).toBe(9);
		expect(form.comments).toBe(false);
		expect(form.seoTitle).toBe('SEO title');
	});
});

describe('hasFloatingDate', () => {
	it('is only true before the post is live', () => {
		expect(hasFloatingDate({ status: 'pending', date: 'a', modified: 'a' })).toBe(true);
		expect(hasFloatingDate({ status: 'future', date: 'a', modified: 'a' })).toBe(false);
	});
});

describe('postPayload', () => {
	it('sends a new post without slug, discussion or date', () => {
		const form = { ...emptyPostForm(3), title: ' Hello ', content: '<p>Text</p>' };
		const payload = postPayload(form, { status: 'draft', tags: [4], saved: null });

		expect(payload).toMatchObject({ title: 'Hello', content: '<p>Text</p>', status: 'draft', author: 3, tags: [4], featured_media: 0 });
		expect(payload).not.toHaveProperty('slug');
		expect(payload).not.toHaveProperty('comment_status');
		expect(payload).not.toHaveProperty('date');
	});

	it('sends the date only when it changed, and null to hand it back', () => {
		const saved = postToForm(post({ status: 'publish' }));

		expect(postPayload(saved, { status: 'publish', tags: [], saved })).not.toHaveProperty('date');
		expect(postPayload({ ...saved, date: '2027-01-01T09:30' }, { status: 'publish', tags: [], saved }).date).toBe('2027-01-01T09:30:00');
		expect(postPayload({ ...saved, date: '' }, { status: 'draft', tags: [], saved }).date).toBeNull();
	});

	it('sends the slug and the discussion of a post that exists', () => {
		const saved = postToForm(post());
		const payload = postPayload({ ...saved, slug: ' new-slug ', comments: false }, { status: 'draft', tags: [], saved });

		expect(payload.slug).toBe('new-slug');
		expect(payload.comment_status).toBe('closed');
	});

	it('sends an empty editor as no content', () => {
		expect(postPayload({ ...emptyPostForm(1), content: '<p></p>' }, { status: 'draft', tags: [], saved: null }).content).toBe('');
	});

	it('sends the SEO fields under their meta keys', () => {
		const payload = postPayload({ ...emptyPostForm(1), seoTitle: ' T ', canonical: 'https://a.test/' }, { status: 'draft', tags: [], saved: null });

		expect(payload.meta).toEqual({ fd_meta_title: 'T', fd_meta_description: '', fd_canonical_url: 'https://a.test/' });
	});
});

describe('isEmptyHtml', () => {
	it('sees through empty paragraphs but not through an image', () => {
		expect(isEmptyHtml('<p></p>')).toBe(true);
		expect(isEmptyHtml('<p>&nbsp;</p>\n')).toBe(true);
		expect(isEmptyHtml('<p><img src="a.png"></p>')).toBe(false);
		expect(isEmptyHtml('<p>a</p>')).toBe(false);
	});
});

describe('splitTags', () => {
	it('trims, drops blanks and repeats whatever the case', () => {
		expect(splitTags(' Vue, news ,, vue,News ')).toEqual(['Vue', 'news']);
	});
});

describe('unsupportedMarkup', () => {
	it('finds nothing in what the editor writes, shortcodes included', () => {
		expect(unsupportedMarkup('<h2>Title</h2><p>Text <a href="#">link</a> <strong>b</strong></p><ul><li>x</li></ul><img src="a.png">[gallery ids="1"]')).toEqual([]);
	});

	it('names the tags and comments it would drop, once each', () => {
		expect(unsupportedMarkup('<p>a</p><!--more--><table><tr><td>1</td></tr></table><IFRAME src="x"></IFRAME><table></table>')).toEqual(['<!-- -->', 'table', 'tr', 'td', 'iframe']);
	});
});

describe('validatePostForm', () => {
	it('refuses a post with nothing in it', () => {
		expect(validatePostForm({ ...emptyPostForm(1), content: '<p></p>' }).title).toBeTruthy();
	});

	it('accepts a title, some content or an excerpt alone', () => {
		expect(validatePostForm({ ...emptyPostForm(1), title: 'A' })).toEqual({});
		expect(validatePostForm({ ...emptyPostForm(1), content: '<p>a</p>' })).toEqual({});
		expect(validatePostForm({ ...emptyPostForm(1), excerpt: 'a' })).toEqual({});
	});
});

describe('the statuses the buttons save with', () => {
	it('publishes, keeps private and scheduled, and sends for review who cannot publish', () => {
		expect(publishStatus('draft', true)).toBe('publish');
		expect(publishStatus('private', true)).toBe('private');
		expect(publishStatus('future', true)).toBe('future');
		expect(publishStatus('draft', false)).toBe('pending');
	});

	it('keeps a post waiting for review when saved as draft', () => {
		expect(draftStatus('pending')).toBe('pending');
		expect(draftStatus('publish')).toBe('draft');
	});
});
