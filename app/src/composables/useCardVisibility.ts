import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue';
import type { DropdownItem } from '@/ui/Dropdown.vue';
import { useScreenLayoutStore } from '@/stores/screenLayout';

/** A card the user may hide. */
export interface ScreenCard {
	/** Stable id, kept in the user's preference: `payment`, `panel:<extension id>`, `acf:<group key>`. */
	id: string;
	/** The card's title, as the menu lists it. */
	label: string;
}

/**
 * Which cards of a screen show, by the user's choice — the "Screen Options" of the native metaboxes,
 * for a detail screen whose cards stay where the screen puts them. A screen whose cards also move
 * uses `useScreenLayout`.
 *
 * Hiding a card only takes it off the screen: whatever it holds stays as it was.
 *
 * @param screen Screen id the choice is kept under (`subscription`).
 * @param cards The cards the user may hide right now, in the order they appear. Cards that always
 *   show (the items) stay out of it.
 * @returns `shows(id)` for the template, `items` for a `Dropdown`, `toggle(id)` for its `select`.
 */
export function useCardVisibility(
	screen: string,
	cards: MaybeRefOrGetter<ScreenCard[]>,
): { shows: (id: string) => boolean; items: ComputedRef<DropdownItem[]>; toggle: (id: string) => void } {
	const store = useScreenLayoutStore();
	const shows = (id: string) => !store.isHidden(screen, id);

	const items = computed<DropdownItem[]>(() =>
		toValue(cards).map((card) => ({ id: card.id, label: card.label, icon: shows(card.id) ? 'check' : 'minus', checked: shows(card.id) })),
	);

	return { shows, items, toggle: (id: string) => store.toggle(screen, id) };
}
