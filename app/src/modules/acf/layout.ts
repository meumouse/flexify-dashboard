import type { AcfField } from './types';

/**
 * How a flat list of fields becomes a form. ACF has no containers for tabs and accordions: a `tab`
 * or an `accordion` field sits in the list, and the fields after it belong to it until the next one.
 */

/** A run of fields under one accordion. */
export interface AccordionBlock {
	kind: 'accordion';
	/** The accordion field: its label is the title. */
	field: AcfField;
	fields: AcfField[];
}

/** A run of fields outside any accordion. */
export interface FieldsBlock {
	kind: 'fields';
	fields: AcfField[];
}

/** One tab and what it holds. */
export interface TabPane {
	/** The tab field: its label is the tab's. */
	field: AcfField;
	blocks: (FieldsBlock | AccordionBlock)[];
}

/** A set of tabs. */
export interface TabsBlock {
	kind: 'tabs';
	tabs: TabPane[];
}

/** A piece of a form, in the order it is drawn. */
export type Block = FieldsBlock | AccordionBlock | TabsBlock;

const isEndpoint = (field: AcfField) => Boolean(Number(field.endpoint));

/** Split a run of fields by its accordions. An accordion marked as endpoint only ends the one before it. */
function byAccordion(fields: AcfField[]): (FieldsBlock | AccordionBlock)[] {
	const blocks: (FieldsBlock | AccordionBlock)[] = [];
	let current: FieldsBlock | AccordionBlock | null = null;

	for (const field of fields) {
		if (field.type === 'accordion') {
			current = isEndpoint(field) ? null : { kind: 'accordion', field, fields: [] };

			if (current) {
				blocks.push(current);
			}

			continue;
		}

		if (!current) {
			current = { kind: 'fields', fields: [] };
			blocks.push(current);
		}

		current.fields.push(field);
	}

	return blocks.filter((block) => block.kind === 'accordion' || block.fields.length > 0);
}

/**
 * Arrange a list of fields into runs, tabs and accordions.
 *
 * Fields before the first tab stay outside the tabs. A tab marked as endpoint starts a new set of
 * tabs, the way ACF draws it.
 *
 * @param fields Fields of a group (or of a group field), in order.
 */
export function arrange(fields: AcfField[]): Block[] {
	const blocks: Block[] = [];
	let loose: AcfField[] = [];
	let tabs: TabsBlock | null = null;
	let pane: { field: AcfField; fields: AcfField[] } | null = null;

	const closePane = () => {
		if (pane && tabs) {
			tabs.tabs.push({ field: pane.field, blocks: byAccordion(pane.fields) });
		}

		pane = null;
	};

	for (const field of fields) {
		if (field.type !== 'tab') {
			(pane ? pane.fields : loose).push(field);
			continue;
		}

		closePane();

		if (!tabs || isEndpoint(field)) {
			blocks.push(...byAccordion(loose));
			loose = [];
			tabs = { kind: 'tabs', tabs: [] };
			blocks.push(tabs);
		}

		pane = { field, fields: [] };
	}

	closePane();
	blocks.push(...byAccordion(loose));

	return blocks;
}
