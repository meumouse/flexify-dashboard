<script setup lang="ts">
import { computed } from 'vue';
import { __, sprintf } from '@/core/i18n';
import Badge from '@/ui/Badge.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { regionSummary } from '@/shared/woo/shipping';
import { useZoneLocations, useZoneMethods } from './queries';

/** A zone's regions and methods in the list, read per zone: the list route returns only names. */

const props = defineProps<{ zoneId: number; labels: Map<string, string>; part: 'regions' | 'methods' }>();

const locations = useZoneLocations(() => props.zoneId, () => props.part === 'regions' && props.zoneId !== 0);
const methods = useZoneMethods(() => props.zoneId, () => props.part === 'methods');

const summary = computed(() => regionSummary(locations.data.value ?? [], props.labels, (count) => sprintf(__('and %d more'), count)));
</script>

<template>
	<template v-if="part === 'regions'">
		<span v-if="zoneId === 0" class="fd:text-ui-muted">{{ __('Everywhere not covered by the other zones') }}</span>
		<Skeleton v-else-if="locations.isPending.value" width="8rem" />
		<span v-else>{{ summary || __('No regions yet') }}</span>
	</template>
	<template v-else>
		<Skeleton v-if="methods.isPending.value" width="6rem" />
		<span v-else-if="!methods.data.value?.length" class="fd:text-ui-muted">{{ __('No shipping methods') }}</span>
		<span v-else class="fd:flex fd:flex-wrap fd:gap-1">
			<Badge v-for="method in methods.data.value" :key="method.instance_id" :tone="method.enabled ? 'info' : 'neutral'">{{ method.title }}</Badge>
		</span>
	</template>
</template>
