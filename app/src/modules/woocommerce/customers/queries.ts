import type { EntryKey } from '@pinia/colada';

/** Cache keys of the customers screen, under `['woo', 'customers']` like the rest of the store. */
export const customerKeys = {
	root: ['woo', 'customers'],
	list: (params: Record<string, string | number>) => ['woo', 'customers', 'list', params],
	customer: (id: number) => ['woo', 'customers', 'customer', id],
} satisfies Record<string, EntryKey | ((...args: never[]) => EntryKey)>;
