/**
 * The SEO form of an object as `flexify-dashboard/v1/seo/form` answers it: one shape for Rank Math,
 * Yoast SEO and All in One SEO (`Integrations\SEO\Provider` on the server).
 */

/** What carries SEO values. */
export type SeoObject = 'post' | 'term';

/** Parts of the form, each with its own permission in the plugin. */
export type SeoSectionName = 'general' | 'advanced' | 'social';

/** What robots can be told beyond indexing or not. */
export const ROBOTS_FLAGS = ['nofollow', 'noarchive', 'nosnippet', 'noimageindex'] as const;

export type SeoRobotsFlag = (typeof ROBOTS_FLAGS)[number];

export type SeoRobots = { index: 'default' | 'index' | 'noindex' } & Record<SeoRobotsFlag, boolean>;

/** What a shared link shows. */
export interface SeoSocial {
	title: string;
	description: string;
	/** Address of the image. */
	image: string;
	/** Its id in the media library, or 0 for an address typed by hand. */
	image_id: number;
}

/** What is stored for an object. */
export interface SeoValues {
	/** As typed, the plugin's variables included. Empty follows the template of the object's kind. */
	title: string;
	description: string;
	focus_keyword: string;
	cornerstone: boolean;
	/** Empty is the object's own address. */
	canonical: string;
	robots: SeoRobots;
	social: SeoSocial;
}

/** What a search engine would show. */
export interface SeoPreview {
	title: string;
	description: string;
	url: string;
}

/** A score the plugin stored the last time its own editor analysed the object. */
export interface SeoScore {
	id: string;
	label: string;
	/** 0 to 100; `null` while the plugin has none to show. */
	value: number | null;
	band: 'good' | 'ok' | 'bad' | 'none';
}

/** What the plugin has a place for. */
export interface SeoFeatures {
	focus_keyword: boolean;
	cornerstone: boolean;
	/** What following the default takes along: every directive, or only indexing. */
	robots_inherit: 'all' | 'index';
	/** Whether an object of this kind has directives beyond indexing or not. */
	robots_flags: boolean;
}

/** The answer of `seo/form`. */
export interface SeoForm {
	/** The plugin printing the site's tags; `null` on a site with none running. */
	plugin: { id: 'rank-math' | 'yoast' | 'aioseo'; name: string } | null;
	/** Names of other SEO plugins running beside it. */
	others?: string[];
	object?: SeoObject;
	id?: number;
	/** `false` when the panel cannot edit this object through the plugin. */
	supported?: boolean;
	sections?: Record<SeoSectionName, boolean>;
	features?: SeoFeatures;
	values?: SeoValues;
	/** Title and description of the object's kind, variables unresolved. */
	templates?: { title: string; description: string };
	preview?: SeoPreview;
	/** The object's own fields the preview was resolved against. */
	subject?: Pick<SeoDraft, 'title' | 'excerpt'>;
	scores?: SeoScore[];
}

/** What the routes take to name an object. */
export interface SeoTarget {
	object: SeoObject;
	/** Id of the object; 0 for one being created. */
	id: number;
	/** Post type or taxonomy. */
	type: string;
}

/** The object's own fields as the screen holds them, which the plugin's variables read. */
export interface SeoDraft {
	title?: string;
	excerpt?: string;
	content?: string;
	slug?: string;
}
