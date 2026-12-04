import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';

/**
 * What a file of the library is to this screen, apart from how it is fetched or drawn.
 */

export type MediaSize = { source_url: string; width: number; height: number; mime_type?: string };

/** An attachment as `wp/v2/media?context=edit` returns it, with the plugin's tags. */
export interface MediaItem {
	id: number;
	slug: string;
	title: { rendered: string; raw?: string };
	alt_text: string;
	caption: { rendered: string; raw?: string };
	description: { rendered: string; raw?: string };
	source_url: string;
	mime_type: string;
	date: string;
	modified: string;
	author: number;
	link: string;
	/** Added to the response by the plugin's media tag taxonomy. */
	media_tags?: MediaTag[];
	media_details?: {
		file?: string;
		filesize?: number;
		width?: number;
		height?: number;
		sizes?: Record<string, MediaSize>;
	};
}

export type MediaTag = { id: number; name: string; count?: number };

export type MediaUsage = { id: number; title: string; edit_link: string; type?: string };

/** What `flexify-dashboard/v1/media-analytics` answers: counts straight from the database. */
export interface MediaAnalytics {
	total_files?: number;
	/** Raw bytes of the uploads folder; `total_size_formatted` is the one meant to be read. */
	total_size?: number;
	total_size_formatted?: string;
	unused_media?: number;
	/** Grouped by the part of the mime type before the slash; MySQL hands the count back as text. */
	file_types?: { file_type: string; count: number | string }[];
}

/** The library filters, as the address bar keeps them (a type, so it fits `FilterValues`). */
export type LibraryFilters = {
	search: string;
	type: string;
	since: string;
	/** `1` for unused files only. */
	unused: string;
	/** Tag ids, comma separated. */
	tags: string;
	orderby: string;
	order: string;
	view: string;
};

export const LIBRARY_DEFAULTS: LibraryFilters = { search: '', type: 'all', since: 'all', unused: '', tags: '', orderby: 'date', order: 'desc', view: 'grid' };

export const PER_PAGE = 30;

/** What the type filter means in the mime types WordPress stores. */
export const MIME_GROUPS: Record<string, string> = {
	image: 'image',
	video: 'video',
	audio: 'audio',
	document: 'application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,application/vnd.ms-excel',
	font: 'font/woff2,font/woff,font/ttf,font/otf,application/vnd.ms-fontobject,application/x-font-ttf',
};

/**
 * The start of an "uploaded since" choice, as the REST API takes it.
 *
 * @param value `today`, `week`, `month`, `year` or anything else for no limit.
 * @param now The moment it is counted from.
 */
export function sinceDate(value: string, now = new Date()): string {
	const days: Record<string, number> = { today: 0, week: 7, month: 30, year: 365 };

	if (!(value in days)) {
		return '';
	}

	const date = new Date(now);

	date.setDate(date.getDate() - days[value]);
	date.setHours(0, 0, 0, 0);

	return date.toISOString();
}

/**
 * The query of a page of the library. The REST API filters images, video and audio by `media_type`;
 * documents and fonts are lists of mime types. "Unused" is asked of the server, which knows where a
 * file is used, and not worked out from the page.
 */
export function libraryParams(filters: LibraryFilters, page: number, now = new Date()): Record<string, unknown> {
	const known = filters.type !== 'all' && MIME_GROUPS[filters.type];

	return {
		context: 'edit',
		page,
		per_page: PER_PAGE,
		search: filters.search,
		order: filters.order,
		orderby: filters.orderby,
		media_type: known && ['image', 'video', 'audio'].includes(filters.type) ? filters.type : '',
		mime_type: known && ['document', 'font'].includes(filters.type) ? MIME_GROUPS[filters.type] : '',
		after: sinceDate(filters.since, now),
		unused: filters.unused === '1' ? 'true' : '',
		unused_mode: filters.unused === '1' ? 'deep' : '',
		tag_ids: filters.tags.split(',').filter(Boolean).map(Number),
	};
}

export const thumbnailOf = (item: MediaItem): string => item.media_details?.sizes?.thumbnail?.source_url ?? item.source_url;

export const fileNameOf = (item: MediaItem): string => (item.media_details?.file ?? item.source_url).split('/').pop() ?? item.slug;

/** What a file is called on screen: its title, or its name on disk. */
export const nameOf = (item: MediaItem): string => htmlToText(item.title?.rendered ?? '') || fileNameOf(item);

/** Raster images the browser draws; an SVG is a document and gets an icon instead. */
export const isImage = (item: MediaItem): boolean => item.mime_type.startsWith('image/') && !item.mime_type.includes('svg');

/** A size the way a person reads one. */
export function formatBytes(bytes: number): string {
	if (!bytes) {
		return '—';
	}

	const units = ['B', 'KB', 'MB', 'GB'];
	const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));

	return `${(bytes / 1024 ** index).toFixed(index ? 1 : 0)} ${units[index]}`;
}

const ICONS: Record<string, string> = { image: 'image', video: 'video', audio: 'music', font: 'font-family', application: 'file-detail', text: 'file-detail' };

/** The icon of a kind of file. */
export const iconFor = (mime: string): string => ICONS[mime.split('/')[0]] ?? 'file';

export type MediaTypeKey = 'image' | 'video' | 'audio' | 'document' | 'other';

/**
 * The counts by the kinds the library's tabs use.
 *
 * The route groups by the first half of the mime type, so a PDF and a Word file both arrive as
 * "application" and a plain text file as "text": those are the documents. Fonts are stored as
 * "application" or "font" depending on the server, so they are not told apart here.
 */
export function typeBreakdown(fileTypes: MediaAnalytics['file_types'] = []): Record<MediaTypeKey, number> {
	const counts: Record<MediaTypeKey, number> = { image: 0, video: 0, audio: 0, document: 0, other: 0 };

	fileTypes.forEach(({ file_type, count }) => {
		const key: MediaTypeKey = ['image', 'video', 'audio'].includes(file_type) ? (file_type as MediaTypeKey) : ['application', 'text'].includes(file_type) ? 'document' : 'other';

		counts[key] += Number(count) || 0;
	});

	return counts;
}

/** Id of the JSON block the media page prints with what may be uploaded. */
export const UPLOAD_RULES_ID = 'fd-media-page-data';

/** What the server accepts as an upload, as the page printed it. */
export type UploadRules = {
	/** Mime types by extension pattern, as WordPress keeps them: `jpg|jpeg|jpe` => `image/jpeg`. */
	allowed_types: Record<string, string>;
	/** Largest file accepted, in bytes; 0 when unknown. */
	max_upload_size: number;
};

export const NO_UPLOAD_RULES: UploadRules = { allowed_types: {}, max_upload_size: 0 };

/** The kind a mime type belongs to, by the same split the library's overview uses. */
function kindOf(mime: string): MediaTypeKey {
	const family = mime.split('/')[0];

	return ['image', 'video', 'audio'].includes(family) ? (family as MediaTypeKey) : ['application', 'text'].includes(family) ? 'document' : 'other';
}

/**
 * The extensions that may be uploaded, by kind and in the order WordPress lists them. Kinds with
 * nothing allowed are left out.
 *
 * @param types Mime types by extension pattern (`jpg|jpeg|jpe` => `image/jpeg`).
 */
export function allowedExtensions(types: Record<string, string>): { kind: MediaTypeKey; extensions: string[] }[] {
	const kinds: MediaTypeKey[] = ['image', 'video', 'audio', 'document', 'other'];

	return kinds
		.map((kind) => ({
			kind,
			extensions: Object.entries(types)
				.filter(([, mime]) => kindOf(mime) === kind)
				.flatMap(([pattern]) => pattern.split('|')),
		}))
		.filter((group) => group.extensions.length > 0);
}

/** The editable fields of a file. */
export type MediaDraft = { title: string; alt_text: string; caption: string; description: string };

/** The form of a file: `raw` is what was written, `rendered` is what the site made of it. */
export function draftOf(item: MediaItem): MediaDraft {
	return {
		title: item.title.raw ?? htmlToText(item.title.rendered),
		alt_text: item.alt_text ?? '',
		caption: item.caption?.raw ?? htmlToText(item.caption?.rendered ?? ''),
		description: item.description?.raw ?? htmlToText(item.description?.rendered ?? ''),
	};
}

/** Only the fields that hold something: a bulk edit never clears what it was not told about. */
export function filledFields(draft: MediaDraft): Partial<MediaDraft> {
	return Object.fromEntries(Object.entries(draft).filter(([, value]) => value.trim() !== '')) as Partial<MediaDraft>;
}

/** The type tabs, in the order the library shows them. */
export function typeTabs(): { value: string; label: string }[] {
	return [
		{ value: 'all', label: __('All') },
		{ value: 'image', label: __('Images') },
		{ value: 'video', label: __('Video') },
		{ value: 'audio', label: __('Audio') },
		{ value: 'document', label: __('Documents') },
		{ value: 'font', label: __('Fonts') },
	];
}
