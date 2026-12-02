<script setup lang="ts">
import type { Component } from 'vue';
import type { DashboardCard } from '@/shared/dashboard/layout';
import DeclarativeWidget from '@/widgets/DeclarativeWidget.vue';
import type { WidgetDefinition } from '@/widgets/types';

/**
 * Draw one registered card by the framework it declared (the 2.0.0 card API):
 *
 * - `vue` (default): the component, given `dateRange`;
 * - `html`: the markup string, as the extension wrote it;
 * - `declarative`: a widget a plugin described as data (`flexify_dashboard/widgets`), drawn by the kit.
 *
 * A `react` card from the 4.x betas has nothing to run on here and is skipped.
 */
defineProps<{ card: DashboardCard; dateRange: [Date, Date] }>();

const kind = (card: DashboardCard) => (card.metadata.framework as string | undefined) ?? (card.metadata.language as string | undefined) ?? 'vue';
</script>

<template>
	<DeclarativeWidget v-if="kind(card) === 'declarative'" :widget="card.component as WidgetDefinition" :date-range="dateRange" />
	<div v-else-if="kind(card) === 'html'" class="fd-card-html" v-html="String(card.component ?? '')" />
	<component :is="card.component as Component" v-else-if="kind(card) === 'vue' && card.component" :date-range="dateRange" />
</template>
