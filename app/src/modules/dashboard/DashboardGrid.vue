<script setup lang="ts">
import { ref } from 'vue';
import { __, sprintf } from '@/core/i18n';
import { GRID_COLUMNS, MAX_CARD_WIDTH, MIN_CARD_WIDTH, type DashboardCard } from '@/shared/dashboard/layout';
import Tooltip from '@/ui/Tooltip.vue';
import Icon from '@/ui/icons/Icon.vue';
import CardRender from './CardRender.vue';

/**
 * The twelve-column grid the cards sit on (TailAdmin).
 *
 * Cards are reordered by dragging their handle, or with the arrow keys on it; they are resized by
 * dragging their right edge, which snaps to whole columns — a card that does not line up with the grid
 * would leave a hole beside it. Each card is a size container, so its content adapts to the room the
 * card has rather than to the window (container queries, `@lg:`, `@5xl:`).
 *
 * Cards below the first screen are not rendered until they are near it (`content-visibility`), which
 * keeps a dashboard of twenty cards as quick to open as one of six.
 */
defineProps<{ cards: DashboardCard[]; dateRange: [Date, Date] }>();

const emit = defineEmits<{ move: [fromId: string, toId: string]; step: [id: string, offset: -1 | 1]; resize: [id: string, width: number] }>();

const grid = ref<HTMLElement | null>(null);
const dragging = ref<string | null>(null);
const resizing = ref<string | null>(null);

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

function drop(card: DashboardCard): void {
	if (dragging.value && dragging.value !== card.metadata.id) {
		emit('move', dragging.value, card.metadata.id);
	}

	dragging.value = null;
}
</script>

<template>
	<div ref="grid" class="grid grid-cols-1 gap-4 md:grid-cols-12 md:gap-6" data-fd-component="dashboard-grid">
		<section
			v-for="(card, index) in cards"
			:id="card.metadata.id"
			:key="card.metadata.id"
			:aria-labelledby="`${card.metadata.id}-title`"
			:class="[
				'group/card @container relative min-w-0 rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03] md:col-span-(--fd-card-span) md:p-6',
				index > 5 ? 'fd-deferred' : '',
				dragging === card.metadata.id ? 'opacity-50' : '',
				resizing === card.metadata.id ? 'ring-2 ring-brand-500/40' : '',
			]"
			:style="{ '--fd-card-span': card.metadata.width }"
			data-fd-component="dashboard-card"
			@dragover="(event) => dragging && dragging !== card.metadata.id && event.preventDefault()"
			@drop.prevent="drop(card)"
		>
			<header class="mb-4 flex items-start justify-between gap-3">
				<h3 :id="`${card.metadata.id}-title`" class="text-theme-md font-semibold text-gray-800 dark:text-white/90">{{ card.metadata.title }}</h3>
				<Tooltip :text="__('Drag to reorder, or use the arrow keys')" :describe="false">
					<button
						type="button"
						draggable="true"
						class="flex size-8 shrink-0 cursor-grab items-center justify-center rounded-lg text-gray-400 opacity-0 transition-opacity focus-visible:opacity-100 group-hover/card:opacity-100 max-md:hidden"
						:aria-label="sprintf(__('Move %s'), String(card.metadata.title))"
						:aria-keyshortcuts="'ArrowUp ArrowDown'"
						@dragstart="dragging = card.metadata.id"
						@dragend="dragging = null"
						@keydown.up.prevent="emit('step', card.metadata.id, -1)"
						@keydown.left.prevent="emit('step', card.metadata.id, -1)"
						@keydown.down.prevent="emit('step', card.metadata.id, 1)"
						@keydown.right.prevent="emit('step', card.metadata.id, 1)"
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
				class="absolute inset-y-4 end-0 hidden w-2 cursor-col-resize rounded-full opacity-0 transition-opacity hover:bg-brand-500/30 focus-visible:bg-brand-500/40 focus-visible:opacity-100 group-hover/card:opacity-100 md:block"
				@pointerdown="startResize($event, card)"
				@keydown.left.prevent="emit('resize', card.metadata.id, card.metadata.width - 1)"
				@keydown.right.prevent="emit('resize', card.metadata.id, card.metadata.width + 1)"
			/>
		</section>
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
</style>
