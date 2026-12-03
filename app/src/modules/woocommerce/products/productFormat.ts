import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import type { BadgeTone } from '@/ui/Badge.vue';
import type { Category, Option, Product } from '@/shared/woo/types';

/**
 * Labels, tones and trees shared by the products list, the quick edit, the editor and the catalog
 * views. Pure: no store, no request.
 */

export interface Labelled {
	tone: BadgeTone;
	label: string;
}

/**
 * The name a product is shown and announced by. A product can be saved without one (a variation whose
 * product is gone, an import that missed the column), and an empty name is a link with no text and a
 * field labelled "Quantity of": its number keeps it apart from the others.
 *
 * @param product The product, or a row of a report about one.
 */
export function productName(product: { id: number; name?: string | null }): string {
	return htmlToText(product.name ?? '').trim() || sprintf(__('Product #%d'), product.id);
}

/** Badge of each product status. */
export const statusBadges = (): Record<string, Labelled> => ({
	publish: { tone: 'success', label: __('Published') },
	draft: { tone: 'neutral', label: __('Draft') },
	pending: { tone: 'warning', label: __('Pending') },
	private: { tone: 'info', label: __('Private') },
	future: { tone: 'info', label: __('Scheduled') },
	trash: { tone: 'neutral', label: __('Trash') },
});

/**
 * Stock badge of a product: out of stock, on backorder, low (at or under the store threshold, while
 * still in stock) or in stock.
 *
 * @param product The product.
 * @param lowStockAmount The store's low stock threshold.
 */
export function stockBadge(product: Pick<Product, 'stock_status' | 'manage_stock' | 'stock_quantity'>, lowStockAmount: number): Labelled {
	if (product.stock_status === 'outofstock') {
		return { tone: 'danger', label: __('Out of stock') };
	}

	if (product.stock_status === 'onbackorder') {
		return { tone: 'warning', label: __('On backorder') };
	}

	if (product.manage_stock && product.stock_quantity !== null && product.stock_quantity <= (lowStockAmount || 2)) {
		return { tone: 'warning', label: __('Low stock') };
	}

	return { tone: 'success', label: __('In stock') };
}

/** `07 Oct 2026`, in the browser's language. Empty for no date. */
export function formatDate(value?: string | null): string {
	return value ? new Intl.DateTimeFormat(undefined, { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value)) : '';
}

/** A category with its decoded name and its depth in the tree. */
export type CategoryNode = Category & { label: string; depth: number };

/**
 * The categories in tree order (each parent followed by its children, siblings by name), with the
 * depth for the indentation. Names come HTML-encoded from the API (`&amp;`), so they are decoded.
 *
 * @param categories Every category, in any order.
 */
export function categoryTree(categories: Category[]): CategoryNode[] {
	const byParent = new Map<number, Category[]>();

	categories.forEach((category) => {
		byParent.set(category.parent, [...(byParent.get(category.parent) ?? []), category]);
	});

	const list: CategoryNode[] = [];

	const walk = (parent: number, depth: number) => {
		[...(byParent.get(parent) ?? [])]
			.map((category) => ({ ...category, label: htmlToText(category.name), depth }))
			.sort((a, b) => a.label.localeCompare(b.label))
			.forEach((category) => {
				list.push(category);
				walk(category.id, depth + 1);
			});
	};

	walk(0, 0);

	return list;
}

/** The category tree as select options, each level indented with a dash. */
export function categoryOptions(categories: Category[]): Option[] {
	return categoryTree(categories).map((category) => ({ value: String(category.id), label: `${'— '.repeat(category.depth)}${category.label}` }));
}

/**
 * Tags typed as a comma separated list, as `wc/v3` takes them: the ones the product already had by
 * id, new ones by name (WooCommerce creates them).
 *
 * @param text What the user typed.
 * @param existing Tags the product had.
 */
export function tagsPayload(text: string, existing: { id: number; name: string }[] = []): ({ id: number } | { name: string })[] {
	return text
		.split(',')
		.map((name) => name.trim())
		.filter(Boolean)
		.map((name) => {
			const match = existing.find((tag) => htmlToText(tag.name).toLowerCase() === name.toLowerCase());

			return match ? { id: match.id } : { name };
		});
}

/** Label of an option value, or the value itself when it is not listed. */
export function labelOf(options: Option[], value: string): string {
	return options.find((option) => String(option.value) === value)?.label ?? value;
}
