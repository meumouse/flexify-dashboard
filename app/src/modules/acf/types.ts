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

/** What a field holds: text, a switch, a list of texts, or the values of a group's sub fields. */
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
