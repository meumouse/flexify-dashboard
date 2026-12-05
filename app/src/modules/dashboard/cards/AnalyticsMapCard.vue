<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { __ } from '@/core/i18n';
import { useSessionStore } from '@/stores/session';
import Button from '@/ui/Button.vue';
import EmptyState from '@/ui/EmptyState.vue';
import CardState from './CardState.vue';
import { useStats } from './analytics';

/**
 * Where the visitors of the period came from, on a Mapbox map. The map library is fetched only when
 * the card is shown and the site has a Mapbox key; without one the card says how to add it.
 */
const props = defineProps<{ dateRange?: [Date, Date] }>();

type GeoRow = { country_code?: string; latitude?: number; longitude?: number; total_views?: number; views?: number };

const session = useSessionStore();
const token = (session.settings as { mapbox_api_key?: string }).mapbox_api_key;

const geo = useStats<GeoRow[] | { data?: GeoRow[] }>('geo', () => props.dateRange);
const rows = computed<GeoRow[]>(() => {
	const data = geo.data.value;

	return Array.isArray(data) ? data : (data?.data ?? []);
});

const container = ref<HTMLElement | null>(null);
let map: { remove: () => void } | null = null;

watch(
	[container, rows],
	async ([element, entries]) => {
		map?.remove();
		map = null;

		if (!token || !element || !entries.length) {
			return;
		}

		const { default: mapbox } = await import('mapbox-gl');
		const dark = document.body.classList.contains('dark');

		mapbox.accessToken = token;

		const instance = new mapbox.Map({ container: element, style: dark ? 'mapbox://styles/mapbox/dark-v11' : 'mapbox://styles/mapbox/light-v11', center: [0, 20], zoom: 1, attributionControl: false });

		entries.forEach((row) => {
			if (typeof row.latitude === 'number' && typeof row.longitude === 'number') {
				new mapbox.Marker({ color: '#008aff' })
					.setLngLat([row.longitude, row.latitude])
					.setPopup(new mapbox.Popup().setText(`${row.country_code ?? ''}: ${row.total_views ?? row.views ?? 0}`))
					.addTo(instance);
			}
		});

		map = instance;
	},
	{ flush: 'post' },
);

onBeforeUnmount(() => map?.remove());
</script>

<template>
	<EmptyState v-if="!token" icon="globe" :title="__('No map yet')" :description="__('Add a Mapbox key to see where your visitors are.')">
		<Button size="sm" variant="outline" :href="`${session.urls.admin}admin.php?page=flexify-dashboard-settings`">{{ __('Open settings') }}</Button>
	</EmptyState>
	<CardState v-else-if="geo.isLoading.value" state="loading" :rows="4" />
	<CardState v-else-if="geo.error.value" state="error" />
	<CardState v-else-if="!rows.length" state="empty" icon="globe" :message="__('No visits in this period.')" />
	<div v-else ref="container" class="fd:h-72 fd:w-full fd:overflow-hidden fd:rounded-xl" role="img" :aria-label="__('Map of where the visitors came from')" />
</template>
