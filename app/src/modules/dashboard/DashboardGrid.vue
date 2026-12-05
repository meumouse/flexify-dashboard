<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref } from 'vue';
import { __, sprintf } from '@/core/i18n';
import { GRID_COLUMNS, MAX_CARD_WIDTH, MIN_CARD_WIDTH, type DashboardCard } from '@/shared/dashboard/layout';
import Tooltip from '@/ui/Tooltip.vue';
import Icon from '@/ui/icons/Icon.vue';
import CardRender from './CardRender.vue';
import { cardAt, dropTarget, reorder } from './reorder';

/**
 * The twelve-column grid the cards sit on (TailAdmin).
 *
 * Cards are reordered by dragging their handle, or with the arrow keys on it; they are resized by
 * dragging their right edge, which snaps to whole columns — a card that does not line up with the grid
 * would leave a hole beside it. Each card is a size container, so its content adapts to the room the
 * card has rather than to the window (container queries, `@lg:`, `@5xl:`).
 *
 * While a card is dragged it follows the pointer above the grid, and a dashed slot of its size stands
 * where it will land; the other cards slide aside to make room (CSS `order`, so nothing moves in the
 * DOM until the drop). Every move animates from where the cards were (FLIP), unless the user asked for
 * less motion (modern-web-guidance, drag-and-drop).
 *
 * Cards below the first screen are not rendered until they are near it (`content-visibility`), which
 * keeps a dashboard of twenty cards as quick to open as one of six.
 */
const props = defineProps<{ cards: DashboardCard[]; dateRange: [Date, Date] }>();

const emit = defineEmits<{ move: [fromId: string, toId: string]; step: [id: string, offset: -1 | 1]; resize: [id: string, width: number] }>();

/** How far the pointer has to travel after a reorder before the next one: cards of different widths would otherwise trade places back and forth under a still pointer. */
const REORDER_DISTANCE = 12;
/** The band at the top and bottom of the scroller where a held card scrolls the page. */
const SCROLL_EDGE = 72;
const ANIMATION = { duration: 220, easing: 'cubic-bezier(0.2, 0, 0, 1)' };

type Drag = {
	id: string;
	pointerId: number;
	/** The order when the card was picked up, and the one previewed now. */
	original: string[];
	order: string[];
	width: number;
	height: number;
	/** Where the pointer holds the card, from its corner. */
	grabX: number;
	grabY: number;
	/** The card's corner in the grid's coordinates. */
	x: number;
	y: number;
	clientX: number;
	clientY: number;
	/** The pointer when the preview last changed. */
	anchorX: number;
	anchorY: number;
};

const grid = ref<HTMLElement | null>(null);
const slot = ref<HTMLElement | null>(null);
const drag = ref<Drag | null>(null);
const resizing = ref<string | null>(null);
const elements = new Map<string, HTMLElement>();
let scroller: HTMLElement | null = null;
let scrollFrame = 0;

function register(id: string, element: unknown): void {
	if (element instanceof HTMLElement) {
		elements.set(id, element);
	} else {
		elements.delete(id);
	}
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Run a change and slide the given elements from where they were to where it put them. Positions
 * are read with any running slide included, so a slide interrupted by the next one carries on from
 * where it is instead of jumping.
 */
async function flip(change: () => void, targets: HTMLElement[], raised?: HTMLElement): Promise<void> {
	const before = new Map(targets.map((element) => [element, element.getBoundingClientRect()]));

	change();
	await nextTick();

	if (reducedMotion()) {
		return;
	}

	before.forEach((from, element) => {
		if (!element.isConnected) {
			return;
		}

		element.getAnimations().forEach((animation) => animation.cancel());

		const to = element.getBoundingClientRect();
		const dx = from.left - to.left;
		const dy = from.top - to.top;

		if (Math.abs(dx) < 1 && Math.abs(dy) < 1) {
			return;
		}

		const animation = element.animate({ translate: [`${dx}px ${dy}px`, '0 0'] }, ANIMATION);

		if (element === raised) {
			element.style.zIndex = '10';
			animation.finished.then(() => element.style.removeProperty('z-index')).catch(() => {});
		}
	});
}

/** Every card but the held one, and the slot: what slides when the preview changes. */
const siblings = (): HTMLElement[] => [...elements].filter(([id]) => id !== drag.value?.id).map(([, element]) => element).concat(slot.value ? [slot.value] : []);

function scrollParent(element: HTMLElement): HTMLElement {
	for (let parent = element.parentElement; parent; parent = parent.parentElement) {
		const { overflowY } = getComputedStyle(parent);

		if (/(auto|scroll)/.test(overflowY) && parent.scrollHeight > parent.clientHeight) {
			return parent;
		}
	}

	return document.scrollingElement as HTMLElement;
}

function startDrag(event: PointerEvent, card: DashboardCard): void {
	const element = elements.get(card.metadata.id);

	if (event.button !== 0 || drag.value || !element || !grid.value) {
		return;
	}

	event.preventDefault();

	const area = grid.value.getBoundingClientRect();
	const box = element.getBoundingClientRect();
	const ids = props.cards.map((entry) => entry.metadata.id);

	drag.value = {
		id: card.metadata.id,
		pointerId: event.pointerId,
		original: ids,
		order: ids,
		width: box.width,
		height: box.height,
		grabX: event.clientX - box.left,
		grabY: event.clientY - box.top,
		x: box.left - area.left,
		y: box.top - area.top,
		clientX: event.clientX,
		clientY: event.clientY,
		anchorX: event.clientX,
		anchorY: event.clientY,
	};

	scroller = scrollParent(grid.value);
	document.documentElement.classList.add('fd-card-dragging');
	window.addEventListener('pointermove', onPointerMove);
	window.addEventListener('pointerup', onPointerUp);
	window.addEventListener('pointercancel', onPointerCancel);
	window.addEventListener('keydown', onKeydown, true);
	window.addEventListener('scroll', onScroll, { capture: true, passive: true });
	scrollFrame = requestAnimationFrame(autoScroll);
}

/** Keep the held card under the pointer, wherever the grid has scrolled to. */
function follow(): void {
	const current = drag.value;

	if (!current || !grid.value) {
		return;
	}

	const area = grid.value.getBoundingClientRect();

	current.x = current.clientX - area.left - current.grabX;
	current.y = current.clientY - area.top - current.grabY;
}

/** Preview the drop on the card under the pointer, from layout boxes so running slides do not mislead it. */
function aim(): void {
	const current = drag.value;

	if (!current || !grid.value || Math.hypot(current.clientX - current.anchorX, current.clientY - current.anchorY) < REORDER_DISTANCE) {
		return;
	}

	const area = grid.value.getBoundingClientRect();
	const boxes = current.order
		.filter((id) => id !== current.id)
		.flatMap((id) => {
			const element = elements.get(id);

			return element ? [{ id, left: element.offsetLeft, top: element.offsetTop, width: element.offsetWidth, height: element.offsetHeight }] : [];
		});
	const target = cardAt(boxes, current.clientX - area.left, current.clientY - area.top);

	if (!target) {
		return;
	}

	const next = reorder(current.order, current.id, target);

	if (next === current.order) {
		return;
	}

	current.anchorX = current.clientX;
	current.anchorY = current.clientY;
	void flip(() => (current.order = next), siblings());
}

function onPointerMove(event: PointerEvent): void {
	const current = drag.value;

	if (!current || event.pointerId !== current.pointerId) {
		return;
	}

	current.clientX = event.clientX;
	current.clientY = event.clientY;
	follow();
	aim();
}

function onScroll(): void {
	follow();
	aim();
}

/** Scroll while the held card is near the top or bottom of the scroller, faster the closer it is. */
function autoScroll(): void {
	const current = drag.value;

	if (!current || !scroller) {
		return;
	}

	const isPage = scroller === document.scrollingElement;
	const top = isPage ? 0 : scroller.getBoundingClientRect().top;
	const bottom = isPage ? window.innerHeight : scroller.getBoundingClientRect().bottom;
	const speed = (depth: number) => Math.min(1, Math.max(0, depth) / SCROLL_EDGE) * 18;
	const delta = speed(current.clientY - (bottom - SCROLL_EDGE)) - speed(top + SCROLL_EDGE - current.clientY);

	if (delta) {
		scroller.scrollTop += delta;
	}

	scrollFrame = requestAnimationFrame(autoScroll);
}

function onPointerUp(event: PointerEvent): void {
	if (event.pointerId === drag.value?.pointerId) {
		void finish(true);
	}
}

function onPointerCancel(event: PointerEvent): void {
	if (event.pointerId === drag.value?.pointerId) {
		void finish(false);
	}
}

function onKeydown(event: KeyboardEvent): void {
	if (event.key === 'Escape') {
		event.preventDefault();
		event.stopPropagation();
		void finish(false);
	}
}

function stopListening(): void {
	cancelAnimationFrame(scrollFrame);
	document.documentElement.classList.remove('fd-card-dragging');
	window.removeEventListener('pointermove', onPointerMove);
	window.removeEventListener('pointerup', onPointerUp);
	window.removeEventListener('pointercancel', onPointerCancel);
	window.removeEventListener('keydown', onKeydown, true);
	window.removeEventListener('scroll', onScroll, { capture: true });
}

/** Drop the card where the slot is, or, when cancelled, send everything back where it was. */
async function finish(keep: boolean): Promise<void> {
	const current = drag.value;

	if (!current) {
		return;
	}

	stopListening();

	const held = elements.get(current.id);
	const target = keep ? dropTarget(current.original, current.order, current.id) : null;

	await flip(
		() => {
			drag.value = null;

			if (target) {
				emit('move', current.id, target);
			}
		},
		[...siblings(), ...(held ? [held] : [])].filter((element) => element !== slot.value),
		held,
	);
}

/** A keyboard move slides like a dragged one. */
function step(id: string, offset: -1 | 1): void {
	void flip(() => emit('step', id, offset), [...elements.values()]);
}

onBeforeUnmount(stopListening);

function startResize(event: PointerEvent, card: DashboardCard): void {
	event.preventDefault();

	const columnWidth = (grid.value?.getBoundingClientRect().width ?? 0) / GRID_COLUMNS;
	const startX = event.clientX;
	const startWidth = card.metadata.width;
	const rtl = getComputedStyle(event.currentTarget as HTMLElement).direction === 'rtl';

	if (!columnWidth) {
		return;
	}

	resizing.value = card.metadata.id;

	const onMove = (moveEvent: PointerEvent) => {
		const columns = Math.round(((moveEvent.clientX - startX) * (rtl ? -1 : 1)) / columnWidth);
		const width = Math.min(MAX_CARD_WIDTH, Math.max(MIN_CARD_WIDTH, startWidth + columns));

		if (width !== card.metadata.width) {
			emit('resize', card.metadata.id, width);
		}
	};

	const onEnd = () => {
		window.removeEventListener('pointermove', onMove);
		window.removeEventListener('pointerup', onEnd);
		window.removeEventListener('pointercancel', onEnd);
		resizing.value = null;
	};

	window.addEventListener('pointermove', onMove);
	window.addEventListener('pointerup', onEnd);
	window.addEventListener('pointercancel', onEnd);
}

/** While a card is held, each card's place comes from the preview; the held one floats above the grid at the pointer. */
function cardStyle(card: DashboardCard): Record<string, string | number> {
	const current = drag.value;
	const style: Record<string, string | number> = { '--fd-card-span': card.metadata.width };

	if (!current) {
		return style;
	}

	style.order = current.order.indexOf(card.metadata.id);

	if (current.id === card.metadata.id) {
		Object.assign(style, { position: 'absolute', left: 0, top: 0, width: `${current.width}px`, height: `${current.height}px`, translate: `${current.x}px ${current.y}px` });
	}

	return style;
}
</script>

<template>
	<div ref="grid" class="fd:relative fd:grid fd:grid-cols-1 fd:gap-4 fd:md:grid-cols-12 fd:md:gap-6" data-fd-component="dashboard-grid">
		<section
			v-for="(card, index) in cards"
			:id="card.metadata.id"
			:ref="(element) => register(card.metadata.id, element)"
			:key="card.metadata.id"
			:aria-labelledby="`${card.metadata.id}-title`"
			:class="[
				'fd:group/card fd:@container fd:relative fd:min-w-0 fd:rounded-2xl fd:border fd:border-gray-200 fd:bg-white fd:p-5 fd:dark:border-gray-800 fd:md:col-span-(--fd-card-span) fd:md:p-6',
				index > 5 && drag?.id !== card.metadata.id ? 'fd-deferred' : '',
				// Held, it floats over other cards, so it needs a solid background in the dark too.
				drag?.id === card.metadata.id ? 'fd:pointer-events-none fd:z-20 fd:shadow-theme-xl fd:ring-2 fd:ring-brand-500/40 fd:dark:bg-gray-900' : 'fd:dark:bg-white/[0.03]',
				resizing === card.metadata.id ? 'fd:ring-2 fd:ring-brand-500/40' : '',
			]"
			:style="cardStyle(card)"
			data-fd-component="dashboard-card"
			:data-fd-dragging="drag?.id === card.metadata.id ? '' : undefined"
		>
			<header class="fd:mb-4 fd:flex fd:items-start fd:justify-between fd:gap-3">
				<h3 :id="`${card.metadata.id}-title`" class="fd:text-theme-md fd:font-semibold fd:text-gray-800 fd:dark:text-white/90">{{ card.metadata.title }}</h3>
				<Tooltip :text="__('Drag to reorder, or use the arrow keys')" :describe="false">
					<button
						type="button"
						class="fd:flex fd:size-8 fd:shrink-0 fd:cursor-grab fd:touch-none fd:items-center fd:justify-center fd:rounded-lg fd:text-gray-400 fd:opacity-0 fd:transition-opacity fd:select-none fd:focus-visible:opacity-100 fd:group-hover/card:opacity-100 fd:max-md:hidden"
						:aria-label="sprintf(__('Move %s'), String(card.metadata.title))"
						:aria-keyshortcuts="'ArrowUp ArrowDown'"
						@pointerdown="startDrag($event, card)"
						@keydown.up.prevent="step(card.metadata.id, -1)"
						@keydown.left.prevent="step(card.metadata.id, -1)"
						@keydown.down.prevent="step(card.metadata.id, 1)"
						@keydown.right.prevent="step(card.metadata.id, 1)"
					>
						<Icon icon="grid" :size="16" />
					</button>
				</Tooltip>
			</header>

			<CardRender :card="card" :date-range="dateRange" />

			<!-- From md up: below it every card is full width. A separator with a value is the ARIA splitter. -->
			<div
				role="separator"
				tabindex="0"
				aria-orientation="vertical"
				:aria-valuemin="MIN_CARD_WIDTH"
				:aria-valuemax="MAX_CARD_WIDTH"
				:aria-valuenow="card.metadata.width"
				:aria-label="sprintf(__('Width of %s'), String(card.metadata.title))"
				class="fd:absolute fd:inset-y-4 fd:end-0 fd:hidden fd:w-2 fd:cursor-col-resize fd:rounded-full fd:opacity-0 fd:transition-opacity fd:hover:bg-brand-500/30 fd:focus-visible:bg-brand-500/40 fd:focus-visible:opacity-100 fd:group-hover/card:opacity-100 fd:md:block"
				@pointerdown="startResize($event, card)"
				@keydown.left.prevent="emit('resize', card.metadata.id, card.metadata.width - 1)"
				@keydown.right.prevent="emit('resize', card.metadata.id, card.metadata.width + 1)"
			/>
		</section>

		<!-- Where the held card will land: its width in columns, its height, its place in the preview. -->
		<div
			v-if="drag"
			ref="slot"
			aria-hidden="true"
			class="fd:rounded-2xl fd:border-2 fd:border-dashed fd:border-brand-500/60 fd:bg-brand-500/5 fd:md:col-span-(--fd-card-span)"
			:style="{
				'--fd-card-span': cards.find((card) => card.metadata.id === drag?.id)?.metadata.width ?? GRID_COLUMNS,
				order: drag.order.indexOf(drag.id),
				minHeight: `${drag.height}px`,
			}"
			data-fd-component="dashboard-drop-slot"
		/>
	</div>
</template>

<style>
/*
 * Cards past the first rows are laid out and painted only when they come near the viewport, with a
 * reserved size so the scrollbar does not jump (modern-web-guidance, defer-rendering-heavy-content).
 * Never on the first screen: deferring what is visible delays it instead.
 */
.fd-deferred {
	content-visibility: auto;
	contain-intrinsic-size: auto 24rem;
}

/* The pointer leaves the handle as soon as the card moves; the grabbing hand and no text selection stay for the whole drag. */
.fd-card-dragging,
.fd-card-dragging * {
	cursor: grabbing !important;
	-webkit-user-select: none;
	user-select: none;
}

@media (forced-colors: active) {
	[data-fd-component='dashboard-drop-slot'] {
		border-color: Highlight;
	}
}
</style>
