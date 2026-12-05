import { defineStore } from 'pinia';
import { ref } from 'vue';
import { bootData } from '@/core/boot';
import { useApi } from '@/core/api';
import { __ } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import { readScreenLayouts, toggleCard, type Arrangement, type StoredLayout } from '@/shared/wp/screenLayout';

/**
 * How this user arranged the cards of the detail and editor screens: hidden cards and column order,
 * by screen.
 *
 * Read from `#fd-script` once per document and kept by the shell across screen swaps
 * (`KEPT_STORES`): the attribute is not printed again when the shell swaps a screen in, so a store
 * started over would go back to what the page said before the user changed anything.
 */
export const useScreenLayoutStore = defineStore('screen-layout', () => {
	const byScreen = ref(readScreenLayouts(bootData().screenLayout));
	const { panel } = useApi();
	const toasts = useToasts();
	let saving: Promise<unknown> = Promise.resolve();

	/**
	 * What the user stored for a screen; an empty layout when nothing was.
	 *
	 * @param screen Screen id, e.g. `order`.
	 */
	function layout(screen: string): StoredLayout {
		return byScreen.value[screen] ?? {};
	}

	/**
	 * Keep a screen's new layout and save it.
	 *
	 * The change shows at once. The saves run one after the other, each with the whole layout, so the
	 * last one the server gets is the last the user made. A failed save keeps the change for the visit.
	 */
	function save(screen: string, next: StoredLayout): void {
		byScreen.value = { ...byScreen.value, [screen]: next };
		saving = saving
			.then(() => panel.request('PUT', 'screen-layout', { screen, hidden: next.hidden ?? [], main: next.main ?? [], side: next.side ?? [] }))
			.catch(() => toasts.error(__('Could not save how the cards are arranged. The change lasts until the page reloads.')));
	}

	/**
	 * Whether the user hid a card.
	 *
	 * @param screen Screen id.
	 * @param card Card id, e.g. `payment` or `panel:invoice`.
	 */
	function isHidden(screen: string, card: string): boolean {
		return layout(screen).hidden?.includes(card) ?? false;
	}

	/**
	 * Hide a card that shows, or show one that is hidden.
	 *
	 * @param screen Screen id.
	 * @param card Card id.
	 */
	function toggle(screen: string, card: string): void {
		save(screen, { ...layout(screen), hidden: toggleCard(layout(screen).hidden ?? [], card) });
	}

	/**
	 * Keep the order of a screen's columns.
	 *
	 * @param screen Screen id.
	 * @param arrangement Every card the user placed, by column.
	 */
	function arrange(screen: string, arrangement: Arrangement): void {
		save(screen, { ...layout(screen), main: arrangement.main, side: arrangement.side });
	}

	/**
	 * Forget the screen's layout: every card shows again, where the screen puts it.
	 *
	 * @param screen Screen id.
	 */
	function reset(screen: string): void {
		save(screen, {});
	}

	return { layout, isHidden, toggle, arrange, reset };
});
