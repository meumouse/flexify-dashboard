/**
 * WooCommerce's system status (`wc/v3/system_status`) as the screen shows it, and as text for a
 * support ticket — the same facts, one per line, grouped as on the screen.
 */

export interface StatusSection {
	title: string;
	rows: { label: string; value: string }[];
}

const yesNo = (value: unknown, yes: string, no: string) => (value ? yes : no);

/** A value as text: lists joined, booleans as the words given, empties as a dash. */
export function statusValue(value: unknown, yes = 'Yes', no = 'No'): string {
	if (typeof value === 'boolean') {
		return yesNo(value, yes, no);
	}

	if (Array.isArray(value)) {
		return value.map((item) => statusValue(item, yes, no)).join(', ');
	}

	if (value === null || value === undefined || value === '') {
		return '–';
	}

	return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

/** The sections as plain text, for pasting in a support ticket. */
export function statusReportText(sections: StatusSection[]): string {
	return sections.map((section) => [`### ${section.title} ###`, '', ...section.rows.map((row) => `${row.label}: ${row.value}`)].join('\n')).join('\n\n');
}
