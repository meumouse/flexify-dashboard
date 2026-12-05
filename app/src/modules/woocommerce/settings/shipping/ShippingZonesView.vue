<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import IconButton from '@/ui/IconButton.vue';
import Link from '@/ui/Link.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import { REST_OF_WORLD, type ShippingZone } from '@/shared/woo/shipping';
import { useWooApi } from '../../api';
import { useWooMutation } from '../../queries';
import { useStoreSettings } from '../store';
import { shippingKeys, useRegionOptions, useZones } from './queries';
import ZoneSummary from './ZoneSummary.vue';

/**
 * Shipping zones in the order WooCommerce matches an address against them (the first zone that
 * covers it wins), with their regions and methods. "Everywhere else" is always last.
 */

const settings = useStoreSettings();
const router = useRouter();
const confirm = useConfirm();
const toasts = useToasts();
const { wc } = useWooApi();

const zones = useZones();
const regions = useRegionOptions();
const labels = computed(() => new Map(regions.value.map((option) => [option.value, option.label])));
const ordered = computed(() => (zones.data.value ?? []).filter((zone) => zone.id !== REST_OF_WORLD));

// WooCommerce links to a zone with `zone_id`; open it here as it would.
onMounted(() => {
	if (settings.boot.zone) {
		void router.replace(`/zone/${settings.boot.zone}`);
	}
});

const reorder = useWooMutation<unknown, ShippingZone[]>(
	(pair) => Promise.all(pair.map((zone) => wc.request('PUT', `shipping/zones/${zone.id}`, { order: zone.order }))),
	[shippingKeys.zones],
);
const remove = useWooMutation<unknown, number>((id) => wc.request('DELETE', `shipping/zones/${id}?force=true`), [shippingKeys.root]);

const columns = computed<TableColumn[]>(() => [
	{ key: 'name', label: __('Zone name') },
	{ key: 'regions', label: __('Regions') },
	{ key: 'methods', label: __('Shipping methods') },
	{ key: 'actions', label: __('Actions'), srOnly: true, align: 'right' },
]);

/** Swap a zone with its neighbour; orders are renumbered so equal ones (all 0 on a new store) move too. */
function move(zone: ShippingZone, step: -1 | 1): void {
	const list = ordered.value;
	const index = list.findIndex((item) => item.id === zone.id);
	const other = list[index + step];

	if (!other) {
		return;
	}

	const renumbered = list.map((item, position) => ({ ...item, order: position }));
	const a = renumbered[index];
	const b = renumbered[index + step];

	void reorder.mutateAsync([
		{ ...a, order: b.order },
		{ ...b, order: a.order },
	]);
}

async function deleteZone(zone: ShippingZone): Promise<void> {
	const confirmed = await confirm({
		title: sprintf(__('Delete the zone “%s”?'), zone.name),
		message: __('Its shipping methods are deleted with it. Addresses in its regions fall to the next zone that covers them.'),
		confirmLabel: __('Delete'),
		danger: true,
	});

	if (confirmed) {
		await remove.mutateAsync(zone.id);
		toasts.success(__('Zone deleted'));
	}
}

const actions = (zone: ShippingZone, index: number): DropdownItem[] => [
	{ id: 'edit', label: __('Edit'), icon: 'edit' },
	...(index > 0 ? [{ id: 'up', label: __('Move up'), icon: 'arrow-up' }] : []),
	...(index < ordered.value.length - 1 ? [{ id: 'down', label: __('Move down'), icon: 'arrow-down' }] : []),
	{ id: 'sep', label: '', separator: true },
	{ id: 'delete', label: __('Delete'), icon: 'trash', danger: true },
].filter(() => zone.id !== REST_OF_WORLD);

function onAction(zone: ShippingZone, id: string): void {
	if (id === 'edit') void router.push(`/zone/${zone.id}`);
	if (id === 'up') move(zone, -1);
	if (id === 'down') move(zone, 1);
	if (id === 'delete') void deleteZone(zone);
}
</script>

<template>
	<Card :title="__('Shipping zones')" :description="__('An address gets the methods of the first zone, from the top, whose regions include it.')">
		<template #actions>
			<Button icon="plus" to="/zone/new">{{ __('Add zone') }}</Button>
		</template>

		<Table :columns="columns" :rows="zones.data.value ?? []" row-key="id" :loading="zones.isPending.value" :error="zones.error.value" :caption="__('Shipping zones')">
			<template #cell-name="{ row }">
				<Link :to="`/zone/${row.id}`" class="fd:font-medium">{{ row.id === 0 ? __('Everywhere else') : row.name }}</Link>
			</template>
			<template #cell-regions="{ row }">
				<ZoneSummary :zone-id="row.id" :labels="labels" part="regions" />
			</template>
			<template #cell-methods="{ row }">
				<ZoneSummary :zone-id="row.id" :labels="labels" part="methods" />
			</template>
			<template #cell-actions="{ row }">
				<Dropdown
					v-if="row.id !== 0"
					:items="actions(row, ordered.findIndex((zone) => zone.id === row.id))"
					:label="sprintf(__('Actions for %s'), row.name)"
					sheet
					@select="onAction(row, $event)"
				>
					<template #trigger="{ toggle, attrs }">
						<IconButton icon="dots-vertical" :label="sprintf(__('Actions for %s'), row.name)" v-bind="attrs" @click="toggle" />
					</template>
				</Dropdown>
			</template>
			<template #empty>
				<EmptyState icon="truck" :title="__('No shipping zones yet')" />
			</template>
		</Table>
	</Card>
</template>
