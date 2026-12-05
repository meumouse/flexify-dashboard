import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue';
import { __, sprintf } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import { arrange, columnOf, stepCard, type Arrangement, type Column } from '@/shared/wp/screenLayout';
import { useScreenLayoutStore } from '@/stores/screenLayout';
import type { ArrangerCard } from '@/ui/CardArranger.vue';

/** A card of a screen whose cards the user may hide and move. */
export interface LayoutCard {
	/** Stable id, kept in the user's layout: `payment`, `panel:<extension id>`, `acf:<group key>`. */
	id: string;
	/** The card's title. */
	label: string;
	/** Where the screen puts it. */
	column: Column;
	/** A card that is the record itself (the items, the publish box): it moves but never hides. */
	fixed?: boolean;
}

/** What the screen draws with: `CardColumns` and `CardArranger` take these as they are. */
export interface ScreenLayout {
	/** Every card the user placed and every card on screen, by column. */
	columns: ComputedRef<Arrangement>;
	/** The cards out of sight. */
	hidden: ComputedRef<string[]>;
	/** The cards that may not change column now. */
	locked: ComputedRef<string[]>;
	/** The cards' titles, by id. */
	labels: ComputedRef<Record<string, string>>;
	/** The cards on screen for the arranger, in the order they are drawn. */
	arranger: ComputedRef<ArrangerCard[]>;
	/** Keep the arrangement `CardColumns` emits. */
	arrange: (arrangement: Arrangement) => void;
	/** Show a hidden card or hide a shown one. */
	toggle: (id: string) => void;
	/** Move a card one place up or down, as the arranger does. */
	step: (id: string, offset: -1 | 1) => void;
	/** Forget the user's layout for this screen. */
	reset: () => void;
}

/**
 * The cards of a detail or editor screen as this user arranged them: which ones are hidden and where
 * each one is — what hiding and dragging do for the metaboxes of the classic screens.
 *
 * Kept per user, by `screen`. Hiding only takes a card out of sight: it stays mounted, so whatever its
 * fields hold is saved with the form.
 *
 * @param screen Screen id the layout is kept under (`order`, `product`, `post`).
 * @param cards The cards on screen now, in the screen's own order. A card that only applies sometimes
 *   (a customer note) is left out when it does not, and keeps the place the user gave it.
 * @param options.reveal Cards that show even when hidden, such as one with a field the save failed on.
 * @param options.locked Cards that may not change column now (unsaved state of their own).
 */
export function useScreenLayout(
	screen: string,
	cards: MaybeRefOrGetter<LayoutCard[]>,
	options: { reveal?: MaybeRefOrGetter<string[]>; locked?: MaybeRefOrGetter<string[]> } = {},
): ScreenLayout {
	const store = useScreenLayoutStore();
	const toasts = useToasts();

	const present = computed(() => toValue(cards));
	const presentIds = computed(() => new Set(present.value.map((card) => card.id)));

	const columns = computed(() =>
		arrange(
			{
				main: present.value.filter((card) => card.column === 'main').map((card) => card.id),
				side: present.value.filter((card) => card.column === 'side').map((card) => card.id),
			},
			store.layout(screen),
		),
	);

	const hidden = computed(() => {
		const reveal = new Set(toValue(options.reveal) ?? []);
		const fixed = new Set(present.value.filter((card) => card.fixed).map((card) => card.id));

		return (store.layout(screen).hidden ?? []).filter((id) => !reveal.has(id) && !fixed.has(id));
	});

	const labels = computed(() => Object.fromEntries(present.value.map((card) => [card.id, card.label])));
	const locked = computed(() => toValue(options.locked) ?? []);

	const arranger = computed<ArrangerCard[]>(() => {
		const byId = new Map(present.value.map((card) => [card.id, card]));

		return (['main', 'side'] as const).flatMap((column) =>
			columns.value[column]
				.filter((id) => byId.has(id))
				.map((id) => ({ id, label: byId.get(id)!.label, column, shown: !hidden.value.includes(id), fixed: byId.get(id)!.fixed })),
		);
	});

	function step(id: string, offset: -1 | 1): void {
		// The arranger lists hidden cards too, so they move among everything it lists.
		const next = stepCard(columns.value, (card) => presentIds.value.has(card), id, offset);

		if (next === columns.value) {
			return;
		}

		if (locked.value.includes(id) && columnOf(next, id) !== columnOf(columns.value, id)) {
			toasts.info(sprintf(__('Save your changes before moving %s to the other column.'), labels.value[id] ?? id));
			return;
		}

		store.arrange(screen, next);
	}

	return {
		columns,
		hidden,
		locked,
		labels,
		arranger,
		arrange: (arrangement) => store.arrange(screen, arrangement),
		toggle: (id) => store.toggle(screen, id),
		step,
		reset: () => store.reset(screen),
	};
}
