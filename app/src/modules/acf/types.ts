/**
 * The shapes `flexify-dashboard/v1/acf/*` answers with: the field groups Advanced Custom Fields
 * locates at an object, described by `Integrations\ACF\Fields` for the panel to draw.
 */

/** Objects whose fields the panel edits. */
export type AcfObject = 'user' | 'term' | 'comment' | 'attachment' | 'post' | 'nav_menu' | 'nav_menu_item';

/** One choice of a list field. */
export interface AcfChoice {
	value: string;
	label: string;
	/** Heading the choice sits under, when the list has groups of choices. */
	group?: string;
}

/** One rule of a field's conditional logic. */
export interface AcfRule {
	/** Key of the field the rule looks at. */
	field: string;
	operator: string;
	value: string;
}

/** What a stored id points at: a post, a term, a user or a file. */
export interface AcfRef {
	/** The stored value: an id as text, or the address of an archive for a page link. */
	value: string;
	label: string;
	/** A second line: the kind of post, the login, the file name. */
	meta?: string;
	/** Address of the file, for an image or a file field. */
	url?: string;
	/** Thumbnail, when the file is an image. */
	image?: string;
}

/** What the stored ids point at, by field key. */
export type AcfRefs = Record<string, AcfRef[]>;

/** One page of what a field can point at. */
export interface AcfChoices {
	items: AcfChoice[];
	/** There are more than this page holds. */
	more: boolean;
}

/**
 * What a field holds: text (an id included), a switch, a list of texts, or an object — the values
 * of a group's sub fields, or the parts of a link (`title`, `url`, `target`).
 */
export type AcfValue = string | boolean | string[] | AcfValues | null;

/** Values by field key. */
export interface AcfValues {
	[key: string]: AcfValue;
}

/** A field as the server describes it. Settings a type does not have are absent. */
export interface AcfField {
	/** ACF's key of the field (`field_…`): what values and errors are keyed by. */
	key: string;
	/** Name of the meta the value is stored in. */
	name: string;
	label: string;
	type: string;
	/** Whether the panel draws this type. A field that is not drawn is listed and never written. */
	drawn: boolean;
	/** Help text, already cut down to formatting by the server. */
	instructions: string;
	required: boolean;
	/** Shown and never written. */
	disabled: boolean;
	/** Share of the row the field takes, as a percentage; 0 for the whole row. */
	width: number;
	/** Groups of rules: the field shows when every rule of any group holds. Empty: always shown. */
	conditional_logic: AcfRule[][];
	/** What the field holds before anything is stored. */
	default: AcfValue;
	choices?: AcfChoice[];
	sub_fields?: AcfField[];
	placeholder?: string;
	prepend?: string;
	append?: string;
	maxlength?: number | string;
	rows?: number | string;
	min?: number | string;
	max?: number | string;
	step?: number | string;
	allow_null?: number | boolean;
	multiple?: number | boolean;
	layout?: string;
	/** Text beside a switch, or the body of a message field (HTML cut down by the server). */
	message?: string;
	/** A tab or an accordion that ends the run before it instead of starting a new one. */
	endpoint?: number | boolean;
	/** An accordion that starts open. */
	open?: number | boolean;
	enable_opacity?: number | boolean;
	/** A field that points at something else holds a list of them, not one. */
	many?: boolean;
}

/** A field group located at the object. */
export interface AcfGroup {
	key: string;
	title: string;
	description: string;
	/** Where ACF puts the group on the native editor: `acf_after_title`, `normal` or `side`. */
	position: string;
	style: string;
	label_placement: string;
	instruction_placement: string;
	/** Parts of the native editor the group asks to hide (`the_content`, `excerpt`…). */
	hide_on_screen: string[];
	fields: AcfField[];
}

/** A field the panel does not draw. */
export interface AcfUndrawn {
	key: string;
	label: string;
	type: string;
}

/** What `acf/form` and `acf/values` answer. */
export interface AcfForm {
	object: AcfObject;
	id: number;
	groups: AcfGroup[];
	values: AcfValues;
	undrawn: AcfUndrawn[];
	/** What the stored ids point at, by field key. */
	refs: AcfRefs;
}

/** What else decides the field groups of an object, besides its id. */
export interface AcfContext {
	taxonomy?: string;
	post_type?: string;
	post_status?: string;
	post_format?: string;
	page_template?: string;
	page_parent?: number;
	/** Terms of a draft, by taxonomy. */
	post_terms?: Record<string, number[]>;
	nav_menu?: number;
	depth?: number;
}

/** Types that only arrange the form: they hold no value. */
export const LAYOUT_TYPES = ['message', 'tab', 'accordion'];

/** Types that hold the id of something else, chosen from a list the server searches. */
export const CHOICE_TYPES = ['post_object', 'page_link', 'relationship', 'taxonomy', 'user'];

/** Types that hold the id of a file of the media library. */
export const MEDIA_TYPES = ['image', 'file'];
