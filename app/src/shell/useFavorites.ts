import { ref } from 'vue';
import type { MenuItem, SubMenuItem } from '@/shared/menu/types';

/**
 * Menu favourites, pinned above the menu. A per-browser preference: they live in local storage, under
 * the key the React sidebar used, and follow a change made in another tab.
 */

const STORAGE_KEY = 'fd-menu-favorites';

export type Favorite = (MenuItem | SubMenuItem) & { settings?: { name?: string; icon?: string } };

const read = (): Favorite[] => {
	try {
		const stored: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');

		return Array.isArray(stored) ? (stored as Favorite[]) : [];
	} catch {
		return [];
	}
};

const favorites = ref<Favorite[]>(typeof window === 'undefined' ? [] : read());
let listening = false;

function persist(next: Favorite[]): void {
	favorites.value = next;

	try {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
	} catch {
		// Kept in memory when storage is blocked.
	}
}

export function useFavorites() {
	if (!listening && typeof window !== 'undefined') {
		listening = true;
		window.addEventListener('storage', (event) => {
			if (event.key === STORAGE_KEY) {
				favorites.value = read();
			}
		});
	}

	function add(item: Favorite): void {
		if (!item?.url || favorites.value.some((favorite) => favorite.url === item.url)) {
			return;
		}

		persist([...favorites.value, { ...item, settings: { icon: 'link', ...item.settings, name: item.settings?.name || item.name || '' } }]);
	}

	function remove(url: string): void {
		persist(favorites.value.filter((favorite) => favorite.url !== url));
	}

	const isFavorite = (url?: string | null): boolean => Boolean(url) && favorites.value.some((favorite) => favorite.url === url);

	return { favorites, add, remove, isFavorite };
}
