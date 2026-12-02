/**
 * Tax rates as `wc/v3/taxes` stores them, the rows the rates table edits, and the CSV WooCommerce
 * imports and exports (same columns, same order, so a file moves between the two screens).
 */

export interface TaxRate {
	id: number;
	country: string;
	state: string;
	postcodes: string[];
	cities: string[];
	rate: string;
	name: string;
	priority: number;
	compound: boolean;
	shipping: boolean;
	order: number;
	class: string;
}

/** A row of the rates table: lists as `;`-separated text, as WooCommerce's table writes them. */
export interface TaxRateRow {
	/** The stored id, or a negative one for a row not saved yet. */
	id: number;
	country: string;
	state: string;
	postcodes: string;
	cities: string;
	rate: string;
	name: string;
	priority: string;
	compound: boolean;
	shipping: boolean;
}

export const TAX_CSV_HEADER = ['Country code', 'State code', 'Postcode / ZIP', 'City', 'Rate %', 'Tax name', 'Priority', 'Compound', 'Shipping', 'Tax class'];

const splitList = (value: string): string[] =>
	value
		.split(';')
		.map((item) => item.trim())
		.filter(Boolean);

export function rateToRow(rate: TaxRate): TaxRateRow {
	return {
		id: rate.id,
		country: rate.country,
		state: rate.state,
		postcodes: rate.postcodes.join('; '),
		cities: rate.cities.join('; '),
		rate: rate.rate,
		name: rate.name,
		priority: String(rate.priority),
		compound: rate.compound,
		shipping: rate.shipping,
	};
}

/** A new, empty row; `id` is negative so it is created on save. */
export function emptyRow(id: number): TaxRateRow {
	return { id, country: '', state: '', postcodes: '', cities: '', rate: '', name: '', priority: '1', compound: false, shipping: true };
}

/** A row as `wc/v3/taxes` takes it. Codes are upper-cased, as WooCommerce stores them. */
export function rowToRate(row: TaxRateRow, taxClass: string, order: number): Omit<TaxRate, 'id'> {
	return {
		country: row.country.trim().toUpperCase(),
		state: row.state.trim().toUpperCase(),
		postcodes: splitList(row.postcodes),
		cities: splitList(row.cities).map((city) => city.toUpperCase()),
		rate: row.rate.trim(),
		name: row.name.trim(),
		priority: Math.max(1, Number.parseInt(row.priority, 10) || 1),
		compound: row.compound,
		shipping: row.shipping,
		order,
		class: taxClass,
	};
}

/**
 * What a save must send to `taxes/batch`: rows to create (negative id), to update (changed), and
 * ids to delete (stored before, gone now).
 */
export function rateChanges(
	before: TaxRateRow[],
	after: TaxRateRow[],
	taxClass: string,
): { create: Omit<TaxRate, 'id'>[]; update: (Omit<TaxRate, 'id'> & { id: number })[]; delete: number[] } {
	const previous = new Map(before.map((row) => [row.id, JSON.stringify(row)]));
	const kept = new Set(after.map((row) => row.id));
	const create: Omit<TaxRate, 'id'>[] = [];
	const update: (Omit<TaxRate, 'id'> & { id: number })[] = [];

	after.forEach((row, order) => {
		if (row.id < 0) {
			create.push(rowToRate(row, taxClass, order));
		} else if (previous.get(row.id) !== JSON.stringify(row) || before.findIndex((item) => item.id === row.id) !== order) {
			update.push({ id: row.id, ...rowToRate(row, taxClass, order) });
		}
	});

	return { create, update, delete: before.filter((row) => !kept.has(row.id)).map((row) => row.id) };
}

/** A CSV cell, quoted when it holds a comma, a quote or a line break. */
function cell(value: string): string {
	return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** The rows as WooCommerce's rates CSV. Empty country or state is written `*`, as WooCommerce does. */
export function ratesToCsv(rows: TaxRateRow[], taxClass: string): string {
	const lines = rows.map((row) => {
		const rate = rowToRate(row, taxClass, 0);

		return [
			rate.country || '*',
			rate.state || '*',
			rate.postcodes.join(';') || '*',
			rate.cities.join(';') || '*',
			rate.rate,
			rate.name,
			String(rate.priority),
			rate.compound ? '1' : '0',
			rate.shipping ? '1' : '0',
			taxClass === 'standard' ? '' : taxClass,
		]
			.map(cell)
			.join(',');
	});

	return [TAX_CSV_HEADER.join(','), ...lines].join('\n');
}

/** The cells of a CSV text, honouring quoted cells with commas, quotes and line breaks. */
export function parseCsv(text: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let value = '';
	let quoted = false;

	for (let index = 0; index < text.length; index += 1) {
		const char = text[index];

		if (quoted) {
			if (char === '"' && text[index + 1] === '"') {
				value += '"';
				index += 1;
			} else if (char === '"') {
				quoted = false;
			} else {
				value += char;
			}
		} else if (char === '"') {
			quoted = true;
		} else if (char === ',') {
			row.push(value);
			value = '';
		} else if (char === '\n' || char === '\r') {
			if (char === '\r' && text[index + 1] === '\n') {
				index += 1;
			}

			row.push(value);
			rows.push(row);
			row = [];
			value = '';
		} else {
			value += char;
		}
	}

	if (value !== '' || row.length) {
		row.push(value);
		rows.push(row);
	}

	return rows.filter((cells) => cells.some((item) => item.trim() !== ''));
}

/**
 * Rows from a rates CSV, new ones (negative ids from `firstId` down). The header line is skipped
 * when present; `*` means "any", as in WooCommerce's files.
 */
export function csvToRows(text: string, firstId = -1): TaxRateRow[] {
	const lines = parseCsv(text);
	const body = lines[0]?.[0]?.trim().toLowerCase() === TAX_CSV_HEADER[0].toLowerCase() ? lines.slice(1) : lines;
	const any = (value = '') => (value.trim() === '*' ? '' : value.trim());

	return body.map((cells, index) => ({
		id: firstId - index,
		country: any(cells[0]),
		state: any(cells[1]),
		postcodes: any(cells[2]).split(';').join('; '),
		cities: any(cells[3]).split(';').join('; '),
		rate: (cells[4] ?? '').trim(),
		name: (cells[5] ?? '').trim(),
		priority: (cells[6] ?? '1').trim() || '1',
		compound: (cells[7] ?? '').trim() === '1',
		shipping: (cells[8] ?? '1').trim() !== '0',
	}));
}
