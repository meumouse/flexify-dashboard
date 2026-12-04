import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import { useSessionStore } from '@/stores/session';
import { CATEGORY_ALIASES, dashboardRegistry } from '@/shared/dashboard/registry.js';
import {
	LAYOUT_KEY,
	VISIBILITY_KEY,
	applyStoredLayout,
	clampWidth,
	readStored,
	writeStored,
	type DashboardCard,
	type RegistrySnapshot,
	type StoredLayout,
} from '@/shared/dashboard/layout';

/** The order of the built-in sections on a site with a store; any other section follows them. */
const STORE_FIRST = ['ecommerce', 'analytics', 'overview'];

/**
 * The cards the dashboard shows, in the order and at the widths this user arranged them.
 *
 * The registry is shared with any plugin that registers a card, so it is used as it is; the layout
 * on top of it (order, widths, hidden cards per section) follows the rules in
 * `@/shared/dashboard/layout`, kept in this browser under the keys the 2.0.0 dashboard used.
 */
export function useDashboardLayout() {
	const session = useSessionStore();

	const snapshot = shallowRef<RegistrySnapshot>({ categories: [], runtimeCardsByCategory: {} });
	const layout = shallowRef<Record<string, DashboardCard[]>>({});
	const hidden = ref<Record<string, string[]>>(readStored(VISIBILITY_KEY, {}));
	const asked = new URLSearchParams(window.location.search).get('dashboard_category') ?? '';
	const chosen = ref<string | null>(null);

	const sync = (next: RegistrySnapshot) => {
		snapshot.value = next;
		layout.value = applyStoredLayout(next.runtimeCardsByCategory ?? {}, readStored<StoredLayout>(LAYOUT_KEY, {}));
	};

	sync(dashboardRegistry.getRegistry() as RegistrySnapshot);
	onBeforeUnmount(dashboardRegistry.subscribe(sync as (snapshot: unknown) => void));

	/*
	 * Only the sections with something this user can see: the built-in e-commerce section of a site
	 * without a store would otherwise be a tab that leads to an empty page.
	 */
	const categories = computed(() => {
		const shown = snapshot.value.categories.filter((entry) => (layout.value[entry.id] ?? []).some(canRender));

		if (!shown.some((entry) => entry.id === 'ecommerce')) {
			return shown;
		}

		// A store owner opens the dashboard for the store: it leads, then analytics, then the site overview.
		const rank = (id: string) => (STORE_FIRST.includes(id) ? STORE_FIRST.indexOf(id) : STORE_FIRST.length);

		return [...shown].sort((left, right) => rank(left.id) - rank(right.id));
	});

	/** The section on screen: the one asked for in the address, else the first. */
	const category = computed<string | null>({
		get: () => {
			const wanted = chosen.value ?? (CATEGORY_ALIASES as Record<string, string>)[asked] ?? asked;

			return categories.value.some((entry) => entry.id === wanted) ? wanted : (categories.value[0]?.id ?? null);
		},
		set: (value) => (chosen.value = value),
	});

	/** A card renders when the user may see it and the plugins it needs are active. */
	function canRender(card: DashboardCard): boolean {
		const capabilities = (card.metadata.requiresCapabilities ?? card.metadata.requires_capabilities) as string[] | undefined;

		if (Array.isArray(capabilities) && capabilities.length && !capabilities.some((capability) => session.can(capability))) {
			return false;
		}

		const plugins = (card.metadata.requiresPlugins ?? card.metadata.requires_plugins) as string[] | undefined;

		return !Array.isArray(plugins) || plugins.every((plugin) => session.isPluginActive(plugin));
	}

	const cards = computed(() => (category.value ? (layout.value[category.value] ?? []).filter(canRender) : []));
	const hiddenIds = computed(() => new Set(category.value ? (hidden.value[category.value] ?? []) : []));
	const visibleCards = computed(() => cards.value.filter((card) => !hiddenIds.value.has(card.metadata.id)));

	function update(updater: (entries: DashboardCard[]) => DashboardCard[]): void {
		if (!category.value) {
			return;
		}

		const next = { ...layout.value, [category.value]: updater(layout.value[category.value] ?? []) };

		layout.value = next;
		writeStored(LAYOUT_KEY, {
			categories: Object.fromEntries(
				Object.entries(next).map(([id, entries]) => [
					id,
					{ order: entries.map((card) => card.metadata.id), widths: Object.fromEntries(entries.map((card) => [card.metadata.id, clampWidth(card.metadata.width, 4)])) },
				]),
			),
		});
	}

	/** Put a card where another one is. */
	function move(fromId: string, toId: string): void {
		update((entries) => {
			const from = entries.findIndex((card) => card.metadata.id === fromId);
			const to = entries.findIndex((card) => card.metadata.id === toId);

			if (from < 0 || to < 0 || from === to) {
				return entries;
			}

			const next = [...entries];

			next.splice(to, 0, next.splice(from, 1)[0]!);

			return next;
		});
	}

	/** Move a card one place earlier or later: the keyboard's way of dragging it. */
	function step(id: string, offset: -1 | 1): void {
		const index = cards.value.findIndex((card) => card.metadata.id === id);
		const target = cards.value[index + offset];

		if (target) {
			move(id, target.metadata.id);
		}
	}

	function resize(id: string, width: number): void {
		update((entries) => entries.map((card) => (card.metadata.id === id ? { ...card, metadata: { ...card.metadata, width: clampWidth(width, card.metadata.width) } } : card)));
	}

	function setVisible(id: string, visible: boolean): void {
		if (!category.value) {
			return;
		}

		const ids = new Set(hidden.value[category.value] ?? []);

		if (visible) {
			ids.delete(id);
		} else {
			ids.add(id);
		}

		hidden.value = { ...hidden.value, [category.value]: [...ids] };
		writeStored(VISIBILITY_KEY, hidden.value);
	}

	return { categories, category, cards, visibleCards, hiddenIds, move, step, resize, setVisible };
}
