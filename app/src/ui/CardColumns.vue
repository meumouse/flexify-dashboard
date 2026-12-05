<script setup lang="ts">
import { Comment, Fragment, Text, computed, nextTick, onBeforeUnmount, ref, useSlots, type VNode } from 'vue';
import { __, sprintf } from '@/core/i18n';
import { columnOf, crossCard, placeCard, stepCard, type Arrangement, type Column } from '@/shared/wp/screenLayout';
import Icon from './icons/Icon.vue';
import Tooltip from './Tooltip.vue';

/**
 * The two columns of a detail or editor screen — the wide one and the one beside it, stacked below
 * 1280px of container — with cards the user can move, like the metaboxes of the classic screens.
 *
 * Each card is a named slot, by its id, and is drawn in the place `columns` gives it, so the order on
 * screen is the order in the DOM: focus and screen readers follow what is seen. A slot that renders
 * nothing (its card does not apply here) takes no place. A card in `hidden` stays mounted, out of
 * sight, so whatever its fields hold is still saved with the form.
 *
 * From 768px a handle on the card's top edge moves it: drag it, or use the arrow keys on it — up and
 * down along the columns read as one list, left and right to the other column. The new place is
 * announced. A move ends in `arrange` with every card's place; nothing changes until the parent
 * passes the new `columns` back.
 *
 * A card that changes column is drawn again, so a card that holds unsaved state of its own goes in
 * `locked` while it does: it moves only within its column.
 */

const props = withDefaults(
	defineProps<{
		/** Every card's id by column, in order. Ids without a slot are kept and skipped. */
		columns: Arrangement;
		/** The cards' titles, for the handles and the announcements. */
		labels: Record<string, string>;
		/** Cards out of sight, still mounted. */
		hidden?: string[];
		/** Cards that may not change column now. */
		locked?: string[];
	}>(),
	{ hidden: () => [], locked: () => [] },
);

const emit = defineEmits<{
	/** A card moved: the whole arrangement after it, and the card. */
	arrange: [arrangement: Arrangement, moved: string];
}>();

defineSlots<Record<string, (props: Record<string, never>) => unknown>>();

const slots = useSlots();

/** Renders the nodes a slot already produced, so each slot is called once per render. */
const VNodes = (nodeProps: { nodes: VNode[] }) => nodeProps.nodes;

/** Whether a slot rendered nothing: only comments (`v-if` false), blank text or empty fragments. */
function isEmpty(nodes: VNode[]): boolean {
	return nodes.every(
		(node) =>
			node.type === Comment ||
			(node.type === Text && !String(node.children ?? '').trim()) ||
			(node.type === Fragment && Array.isArray(node.children) && isEmpty(node.children as VNode[])),
	);
}

/**
 * The cards of a column that apply here, with what their slots rendered. Called once per column and
 * render, so each slot runs once.
 */
function cardsOf(column: Column): { id: string; nodes: VNode[] }[] {
	return shown.value[column].flatMap((id) => {
		const nodes = slots[id]?.({}) as VNode[] | undefined;

		return nodes && !isEmpty(nodes) ? [{ id, nodes }] : [];
	});
}

const COLUMN_NAMES = computed<Record<Column, string>>(() => ({ main: __('Main column'), side: __('Sidebar') }));

type Drag = { id: string; pointerId: number; x: number; y: number; preview: Arrangement; origin: Column };

const drag = ref<Drag | null>(null);
const announcement = ref('');
const root = ref<HTMLElement | null>(null);
const columnElements = { main: ref<HTMLElement | null>(null), side: ref<HTMLElement | null>(null) };

/** What is drawn: the preview while a card is held, the parent's arrangement otherwise. */
const shown = computed(() => drag.value?.preview ?? props.columns);

/** The cards drawn now, by column: in the DOM and not hidden. */
function onScreen(column: Column): HTMLElement[] {
	return [...(columnElements[column].value?.querySelectorAll<HTMLElement>(':scope > [data-fd-card]:not([data-fd-hidden])') ?? [])];
}

const isOnScreen = (id: string) => Boolean(root.value?.querySelector(`[data-fd-card="${CSS.escape(id)}"]:not([data-fd-hidden])`));

function announce(arrangement: Arrangement, id: string): void {
	const column = columnOf(arrangement, id);

	if (!column) {
		return;
	}

	const cards = arrangement[column].filter((card) => card === id || isOnScreen(card));

	announcement.value = sprintf(
		/* translators: 1: card title, 2: its position, 3: how many cards the column has, 4: the column's name */
		__('%1$s: position %2$d of %3$d, %4$s.'),
		props.labels[id] ?? id,
		cards.indexOf(id) + 1,
		cards.length,
		COLUMN_NAMES.value[column],
	);
}

/** Emit a move, unless it takes a locked card to the other column; keep the focus on its handle. */
async function commit(next: Arrangement, id: string): Promise<void> {
	if (next === props.columns || (props.locked.includes(id) && columnOf(next, id) !== columnOf(props.columns, id))) {
		return;
	}

	emit('arrange', next, id);
	announce(next, id);
	// Moving a node in the DOM takes the focus away from it.
	await nextTick();
	root.value?.querySelector<HTMLElement>(`[data-fd-card-handle="${CSS.escape(id)}"]`)?.focus();
}

function onHandleKeydown(event: KeyboardEvent, id: string): void {
	const rtl = getComputedStyle(event.currentTarget as HTMLElement).direction === 'rtl';
	const column = columnOf(props.columns, id);
	const toward: Record<string, Column> = rtl ? { ArrowLeft: 'side', ArrowRight: 'main' } : { ArrowLeft: 'main', ArrowRight: 'side' };

	if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
		event.preventDefault();
		void commit(stepCard(props.columns, isOnScreen, id, event.key === 'ArrowUp' ? -1 : 1), id);
	} else if (toward[event.key]) {
		event.preventDefault();

		if (toward[event.key] !== column) {
			void commit(crossCard(props.columns, isOnScreen, id), id);
		}
	}
}

const midpoint = (element: Element) => {
	const box = element.getBoundingClientRect();

	return box.top + box.height / 2;
};

/** Whether a point lies across a column's width. */
function overColumn(column: Column, x: number): boolean {
	const box = columnElements[column].value?.getBoundingClientRect();

	return Boolean(box && x >= box.left && x <= box.right);
}

/**
 * The preview one step closer to the pointer. A card swaps with a neighbour only once the pointer is
 * past the neighbour's middle, measured where the neighbour is now: after a swap the neighbour has
 * moved away by the held card's height, so the pointer is no longer past it and the two do not trade
 * places back and forth.
 */
function follow(current: Drag): Arrangement {
	const { id, preview, x, y } = current;
	const column = columnOf(preview, id)!;
	const other: Column = column === 'main' ? 'side' : 'main';
	const sideBySide = Math.abs((columnElements.main.value?.getBoundingClientRect().left ?? 0) - (columnElements.side.value?.getBoundingClientRect().left ?? 0)) > 1;

	if (sideBySide && overColumn(other, x) && !overColumn(column, x) && !props.locked.includes(id)) {
		const below = onScreen(other).find((element) => midpoint(element) > y);

		return placeCard(preview, id, other, below?.dataset.fdCard ?? null);
	}

	// Stacked, the columns read as one list; side by side, each is its own.
	const sequence = sideBySide ? onScreen(column) : [...onScreen('main'), ...onScreen('side')];
	const index = sequence.findIndex((element) => element.dataset.fdCard === id);
	const previous = sequence[index - 1];
	const next = sequence[index + 1];

	if (previous && y < midpoint(previous)) {
		return stepCard(preview, isOnScreen, id, -1);
	}

	if (next && y > midpoint(next)) {
		return stepCard(preview, isOnScreen, id, 1);
	}

	return preview;
}

function onPointerMove(event: PointerEvent): void {
	const current = drag.value;

	if (!current || event.pointerId !== current.pointerId) {
		return;
	}

	current.x = event.clientX;
	current.y = event.clientY;

	const next = follow(current);

	if (next !== current.preview && !(props.locked.includes(current.id) && columnOf(next, current.id) !== current.origin)) {
		current.preview = next;
	}
}

function stopDrag(keep: boolean): void {
	const current = drag.value;

	window.removeEventListener('pointermove', onPointerMove);
	window.removeEventListener('pointerup', onPointerUp);
	window.removeEventListener('pointercancel', onPointerCancel);
	window.removeEventListener('keydown', onEscape, true);
	document.documentElement.classList.remove('fd-card-dragging');
	drag.value = null;

	if (keep && current && current.preview !== props.columns) {
		void commit(current.preview, current.id);
	}
}

const onPointerUp = (event: PointerEvent) => event.pointerId === drag.value?.pointerId && stopDrag(true);
const onPointerCancel = (event: PointerEvent) => event.pointerId === drag.value?.pointerId && stopDrag(false);

function onEscape(event: KeyboardEvent): void {
	if (event.key === 'Escape') {
		event.preventDefault();
		event.stopPropagation();
		stopDrag(false);
	}
}

function startDrag(event: PointerEvent, id: string): void {
	if (event.button !== 0 || drag.value) {
		return;
	}

	event.preventDefault();
	drag.value = { id, pointerId: event.pointerId, x: event.clientX, y: event.clientY, preview: props.columns, origin: columnOf(props.columns, id) ?? 'main' };
	document.documentElement.classList.add('fd-card-dragging');
	window.addEventListener('pointermove', onPointerMove);
	window.addEventListener('pointerup', onPointerUp);
	window.addEventListener('pointercancel', onPointerCancel);
	window.addEventListener('keydown', onEscape, true);
}

onBeforeUnmount(() => drag.value && stopDrag(false));
</script>

<template>
	<div ref="root" class="fd:relative fd:grid fd:gap-6 fd:@5xl:grid-cols-3" data-fd-component="card-columns">
		<div
			v-for="column in ['main', 'side'] as const"
			:key="column"
			:ref="(element) => (columnElements[column].value = element as HTMLElement | null)"
			:class="[
				'fd:flex fd:min-w-0 fd:flex-col fd:gap-6',
				column === 'main' ? 'fd:@5xl:col-span-2' : '',
				drag && !cardsOf(column).length ? 'fd:min-h-24 fd:rounded-2xl fd:border-2 fd:border-dashed fd:border-ui-border' : '',
			]"
			:data-fd-column="column"
		>
			<template v-for="{ id, nodes } in cardsOf(column)" :key="id">
				<div
					v-show="!hidden.includes(id)"
					:class="['fd:group/card-slot fd:relative fd:min-w-0', drag?.id === id ? 'fd:rounded-2xl fd:opacity-60 fd:ring-2 fd:ring-ui-primary/40' : '']"
					:data-fd-card="id"
					:data-fd-hidden="hidden.includes(id) ? '' : undefined"
				>
					<Tooltip :text="__('Drag to reorder, or use the arrow keys')" :describe="false">
						<button
							type="button"
							class="fd:absolute fd:-top-3 fd:left-1/2 fd:z-10 fd:flex fd:h-6 fd:w-10 fd:-translate-x-1/2 fd:cursor-grab fd:touch-none fd:items-center fd:justify-center fd:rounded-full fd:border fd:border-ui-border fd:bg-(--fd-ui-card-bg) fd:text-ui-muted fd:opacity-0 fd:shadow-theme-xs fd:transition-opacity fd:select-none fd:hover:text-ui-text fd:focus-visible:opacity-100 fd:group-hover/card-slot:opacity-100 fd:max-md:hidden fd:[@media(hover:none)]:opacity-100"
							:aria-label="sprintf(__('Move %s'), labels[id] ?? id)"
							aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
							:data-fd-card-handle="id"
							@pointerdown="startDrag($event, id)"
							@keydown="onHandleKeydown($event, id)"
						>
							<Icon icon="grid" :size="14" />
						</button>
					</Tooltip>
					<VNodes :nodes="nodes" />
				</div>
			</template>
			<slot :name="`${column}-end`" />
		</div>

		<p class="fd:sr-only" aria-live="polite">{{ announcement }}</p>

		<!-- What is held follows the pointer, by name: the card itself stays in the columns, where it will land. -->
		<div
			v-if="drag"
			aria-hidden="true"
			class="fd:pointer-events-none fd:fixed fd:z-50 fd:rounded-lg fd:bg-ui-primary fd:px-3 fd:py-1.5 fd:text-theme-sm fd:font-medium fd:text-white fd:shadow-theme-lg"
			:style="{ left: `${drag.x + 12}px`, top: `${drag.y + 12}px` }"
		>
			{{ labels[drag.id] ?? drag.id }}
		</div>
	</div>
</template>

<style>
/* The pointer leaves the handle as soon as the card moves; the grabbing hand and no text selection stay for the whole drag. */
.fd-card-dragging,
.fd-card-dragging * {
	cursor: grabbing !important;
	-webkit-user-select: none;
	user-select: none;
}
</style>
