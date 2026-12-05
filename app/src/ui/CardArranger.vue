<script setup lang="ts">
import { computed, ref } from 'vue';
import { __, sprintf } from '@/core/i18n';
import type { Column } from '@/shared/wp/screenLayout';
import Button from './Button.vue';
import IconButton from './IconButton.vue';
import Popover from './Popover.vue';
import Switch from './Switch.vue';

/**
 * The cards of a screen as a list, to show, hide and move each one: the "Screen Options" of the
 * classic screens, plus the moves the handles of `CardColumns` make, for whoever cannot drag (a phone,
 * where it opens as a bottom sheet) or would rather not.
 *
 * Up and down follow the columns read as one list, as they stack on a phone: the first card of the
 * sidebar goes up to the end of the main column.
 */

/** A card as the list shows it. */
export interface ArrangerCard {
	id: string;
	label: string;
	/** The column it is in now. */
	column: Column;
	/** Whether it shows. */
	shown: boolean;
	/** A card that is the record itself (the items, the publish box): it moves but never hides. */
	fixed?: boolean;
}

const props = defineProps<{
	/** The cards on the screen, in the order they are drawn: main column, then sidebar. */
	cards: ArrangerCard[];
}>();

const emit = defineEmits<{
	toggle: [id: string];
	step: [id: string, offset: -1 | 1];
	reset: [];
}>();

const open = ref(false);
const label = computed(() => __('Arrange cards'));

const groups = computed(() =>
	(['main', 'side'] as const)
		.map((column) => ({ column, title: column === 'main' ? __('Main column') : __('Sidebar'), cards: props.cards.filter((card) => card.column === column) }))
		.filter((group) => group.cards.length),
);

const isFirst = (card: ArrangerCard) => props.cards[0]?.id === card.id;
const isLast = (card: ArrangerCard) => props.cards.at(-1)?.id === card.id;
</script>

<template>
	<Popover v-model:open="open" :label="label" width="22rem" sheet>
		<template #trigger="{ toggle, attrs }">
			<IconButton icon="layout" :label="label" variant="outline" v-bind="attrs" @click="toggle" />
		</template>
		<template #default="{ close }">
			<div class="fd:flex fd:flex-col fd:gap-4 fd:p-4" data-fd-component="card-arranger">
				<h2 class="fd:text-theme-md fd:font-semibold fd:text-ui-text">{{ label }}</h2>
				<section v-for="group in groups" :key="group.column" :aria-label="group.title" class="fd:flex fd:flex-col fd:gap-1">
					<h3 class="fd:text-theme-xs fd:font-medium fd:tracking-wide fd:text-ui-muted fd:uppercase">{{ group.title }}</h3>
					<ul class="fd:flex fd:flex-col">
						<li v-for="card in group.cards" :key="card.id" class="fd:flex fd:items-center fd:gap-2 fd:py-1" :data-fd-arranger-card="card.id">
							<span :class="['fd:min-w-0 fd:flex-1 fd:truncate fd:text-theme-sm', card.shown ? 'fd:text-ui-text' : 'fd:text-ui-muted']">{{ card.label }}</span>
							<Switch v-if="!card.fixed" :model-value="card.shown" :label="sprintf(__('Show %s'), card.label)" @update:model-value="emit('toggle', card.id)" />
							<IconButton icon="arrow-up" variant="ghost" :label="sprintf(__('Move %s up'), card.label)" :disabled="isFirst(card)" @click="emit('step', card.id, -1)" />
							<IconButton icon="arrow-down" variant="ghost" :label="sprintf(__('Move %s down'), card.label)" :disabled="isLast(card)" @click="emit('step', card.id, 1)" />
						</li>
					</ul>
				</section>
				<div class="fd:flex fd:justify-end fd:border-t fd:border-ui-border fd:pt-3">
					<Button
						variant="ghost"
						size="sm"
						icon="undo"
						@click="
							emit('reset');
							close();
						"
					>
						{{ __('Restore the default layout') }}
					</Button>
				</div>
			</div>
		</template>
	</Popover>
</template>
