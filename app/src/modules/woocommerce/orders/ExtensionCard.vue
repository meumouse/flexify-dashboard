<script setup lang="ts">
import { computed, type Component } from 'vue';
import Card from '@/ui/Card.vue';
import type { ExtensionCard, Order, OrderContext } from '@/shared/woo/types';

/**
 * A card another plugin adds to the order sidebar through `flexify-dashboard/orders/detail/sidebar`:
 * a Vue component given `order` and `context`, or an HTML string the extension wrote. A React card
 * from the 4.x betas has nothing to run on here and is left out by the details screen.
 */
const props = defineProps<{ card: ExtensionCard; order: Order; context: OrderContext | null }>();

const framework = computed(() => props.card.metadata?.framework ?? props.card.metadata?.language ?? 'vue');
</script>

<template>
	<Card :title="card.title || ''" :class="card.metadata?.className">
		<!-- The extension's own markup, as it registered it (the 2.0.0 card API). -->
		<div v-if="framework === 'html'" v-html="String(card.component ?? '')" />
		<component :is="card.component as Component" v-else :order="order" :context="context" />
	</Card>
</template>
