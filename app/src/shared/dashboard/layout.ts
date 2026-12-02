/**
 * The dashboard layout on top of the card registry: the order and widths each user arranged, and
 * the cards they hid, kept in this browser. Shared by the React and Vue dashboards.
 */

export const LAYOUT_KEY = 'flexify-dashboard:dashboard-layout:v1';
export const VISIBILITY_KEY = 'flexify-dashboard:dashboard-visibility:v2';

export const GRID_COLUMNS = 12;
export const MIN_CARD_WIDTH = 3;
export const MAX_CARD_WIDTH = 12;

export type DashboardCard = {
	component?: unknown;
	metadata: {
		id: string;
		title?: string;
		width: number;
		mobileWidth: number;
		[key: string]: unknown;
	};
};

export type DashboardCategory = {
	id: string;
	label: string;
};

export type RegistrySnapshot = {
	categories: DashboardCategory[];
	runtimeCardsByCategory: Record<string, DashboardCard[]>;
};

export type StoredLayout = {
	categories?: Record<string, { order?: string[]; widths?: Record<string, number> }>;
};

export const readStored = <T,>(key: string, fallback: T): T => {
	try {
		const stored = window.localStorage.getItem(key);

		return stored ? (JSON.parse(stored) as T) : fallback;
	} catch {
		return fallback;
	}
};

export const writeStored = (key: string, value: unknown) => {
	try {
		window.localStorage.setItem(key, JSON.stringify(value));
	} catch {
		// The arrangement then lasts for this visit only.
	}
};

export const clampWidth = (width: unknown, fallback = 4, min = MIN_CARD_WIDTH): number => {
	const parsed = Number.parseInt(String(width), 10);

	return Number.isNaN(parsed) ? fallback : Math.min(MAX_CARD_WIDTH, Math.max(min, parsed));
};

/** Apply the saved order and widths over what the registry offers. */
export const applyStoredLayout = (cardsByCategory: Record<string, DashboardCard[]>, stored: StoredLayout): Record<string, DashboardCard[]> => {
	const result: Record<string, DashboardCard[]> = {};

	Object.entries(cardsByCategory).forEach(([category, cards]) => {
		const layout = stored.categories?.[category] ?? {};
		const byId = new Map(
			cards.map((card) => [
				card.metadata.id,
				{ ...card, metadata: { ...card.metadata, width: clampWidth(card.metadata.width, 4), mobileWidth: clampWidth(card.metadata.mobileWidth ?? 12, 12, 1) } },
			])
		);

		const ordered: DashboardCard[] = [];

		(layout.order ?? []).forEach((id) => {
			const card = byId.get(id);

			if (card) {
				ordered.push(card);
				byId.delete(id);
			}
		});

		// Cards the site gained since the layout was saved go to the end.
		byId.forEach((card) => ordered.push(card));

		result[category] = ordered.map((card) => {
			const savedWidth = layout.widths?.[card.metadata.id];

			return savedWidth == null ? card : { ...card, metadata: { ...card.metadata, width: clampWidth(savedWidth, card.metadata.width) } };
		});
	});

	return result;
};
