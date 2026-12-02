<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import EmptyState from '@/ui/EmptyState.vue';
import Table from '@/ui/Table.vue';
import { cellText, resultGrid, ROW_KEY } from './database';

/**
 * Rows out of the database, whatever their columns. A table on wide screens (scrolling sideways when
 * there are many columns); on a phone each row is a card of column/value pairs.
 */
const props = withDefaults(defineProps<{ rows: Record<string, unknown>[]; loading?: boolean; caption: string }>(), { loading: false });

const grid = computed(() => resultGrid(props.rows));
const columns = computed(() => grid.value.columns.map((key) => ({ key, label: key })));
</script>

<template>
	<div class="@container">
		<Table :columns="columns" :rows="grid.rows" :row-key="ROW_KEY" :loading="loading" :caption="caption">
			<template v-for="column in grid.columns" :key="column" #[`cell-${column}`]="{ value }">
				<span v-if="cellText(value)" class="inline-block max-w-xs truncate align-bottom font-mono text-theme-xs @max-3xl:max-w-[60cqw]" :title="cellText(value)">{{ cellText(value) }}</span>
				<span v-else class="font-mono text-theme-xs text-ui-muted">NULL</span>
			</template>
			<template #empty>
				<EmptyState icon="table" :title="__('No rows')" />
			</template>
		</Table>
	</div>
</template>
