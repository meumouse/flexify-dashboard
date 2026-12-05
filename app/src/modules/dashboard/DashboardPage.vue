<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useFragments } from '@/composables/useFragments';
import { __, sprintf } from '@/core/i18n';
import { dashboardRegistry } from '@/shared/dashboard/registry.js';
import PageShell from '@/shell/PageShell.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Modal from '@/ui/Modal.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Tabs from '@/ui/Tabs.vue';
import DashboardGrid from './DashboardGrid.vue';
import PeriodPicker from './PeriodPicker.vue';
import { isoDate, parseDay } from './cards/shared';
import { useDashboardLayout } from './useDashboardLayout';

/**
 * The dashboard: the cards registered for a section, over the period the user picked.
 *
 * The period and the section travel in the address bar, so a view can be linked to and survives a
 * reload.
 */
const { categories, category, cards, visibleCards, hiddenIds, move, step, resize, setVisible } = useDashboardLayout();

// The classic widgets other plugins register with `wp_add_dashboard_widget()`: each becomes a card
// with what the widget printed, for reading. A widget its own script draws arrives without it.
const widgets = useFragments({ region: 'dashboard' });

watch(
	widgets.tabs,
	(list) =>
		list.forEach((widget) =>
			dashboardRegistry.registerCard(
				{ id: `wp-widget-${widget.id}`, title: widget.label, category: 'overview', width: 4, mobileWidth: 12, priority: 900, framework: 'html', component: widgets.slot(widget.id) },
				`wp-widget:${widget.id}`,
			),
		),
	{ immediate: true },
);

const initialRange = (): [Date, Date] => {
	const params = new URLSearchParams(window.location.search);
	const from = parseDay(params.get('date_from'));
	const to = parseDay(params.get('date_to'));

	if (from && to) {
		return [from, to];
	}

	const start = new Date();

	start.setDate(start.getDate() - 6);

	return [start, new Date()];
};

const range = ref<[Date, Date]>(initialRange());
const days = computed(() => Math.round((range.value[1].getTime() - range.value[0].getTime()) / 86_400_000) + 1);
const visibilityOpen = ref(false);

watch(
	[range, category],
	([value, section]) => {
		const params = new URLSearchParams(window.location.search);

		params.set('date_from', isoDate(value[0]));
		params.set('date_to', isoDate(value[1]));

		if (section) {
			params.set('dashboard_category', section);
		}

		window.history.replaceState(window.history.state, '', `${window.location.pathname}?${params.toString()}`);
	},
	{ immediate: true },
);

const tabs = computed(() => categories.value.map((entry) => ({ value: entry.id, label: entry.label })));
const section = computed({ get: () => category.value ?? '', set: (value: string) => (category.value = value) });
</script>

<template>
	<PageShell width="full">
		<PageHeader :title="__('Dashboard')" :description="sprintf(__('Last %s days'), String(days))">
			<template #actions>
				<PeriodPicker v-model="range" />
				<Button variant="outline" icon="grid" @click="visibilityOpen = true">{{ __('Cards') }}</Button>
			</template>
		</PageHeader>

		<Tabs v-if="tabs.length > 1" v-model="section" :tabs="tabs" :label="__('Dashboard sections')" class="fd:mb-6 fd:mt-4" />

		<DashboardGrid v-if="visibleCards.length" :cards="visibleCards" :date-range="range" @move="move" @step="step" @resize="resize" />

		<Card v-else>
			<EmptyState
				icon="grid"
				:title="cards.length ? __('Every card is hidden') : __('No cards here yet')"
				:description="cards.length ? __('Bring one back to see it on the dashboard again.') : __('Cards registered by the plugin and its extensions appear here.')"
			>
				<Button v-if="cards.length" @click="visibilityOpen = true">{{ __('Choose cards') }}</Button>
			</EmptyState>
		</Card>

		<Modal v-model:open="visibilityOpen" :title="__('Cards on the dashboard')" :description="__('Pick what this section shows.')">
			<div class="fd:grid fd:gap-3">
				<Checkbox
					v-for="card in cards"
					:key="card.metadata.id"
					:model-value="!hiddenIds.has(card.metadata.id)"
					:label="String(card.metadata.title ?? card.metadata.id)"
					@update:model-value="(checked: boolean) => setVisible(card.metadata.id, checked)"
				/>
				<p v-if="!cards.length" class="fd:text-theme-sm fd:text-ui-muted">{{ __('No cards registered for this section.') }}</p>
			</div>
		</Modal>
	</PageShell>
</template>
