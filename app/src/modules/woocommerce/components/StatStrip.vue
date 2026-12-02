<script setup lang="ts">
import Skeleton from '@/ui/Skeleton.vue';

/** One counter of the strip. */
export interface StatItem {
	key: string;
	label: string;
	value: string;
	hint?: string;
	tone?: 'default' | 'success' | 'warning' | 'danger' | 'info';
	/** The counter is also a filter: pressing it applies it. */
	clickable?: boolean;
	/** The filter it stands for is the one in use. */
	active?: boolean;
}

/**
 * The counters above a list (published, out of stock, processing…). A counter that is also a filter
 * is a toggle button, pressed while its filter is in use. Two columns on phones, four from tablets.
 */
withDefaults(defineProps<{ items: StatItem[]; loading?: boolean; label: string }>(), { loading: false });

const emit = defineEmits<{ select: [item: StatItem] }>();

const tones: Record<NonNullable<StatItem['tone']>, string> = {
	default: 'text-ui-text',
	success: 'text-ui-success',
	warning: 'text-ui-warning',
	danger: 'text-ui-danger',
	info: 'text-ui-info',
};
</script>

<template>
	<ul class="grid grid-cols-2 gap-3 @3xl:grid-cols-4" :aria-label="label" data-fd-component="stat-strip">
		<li v-for="item in items" :key="item.key">
			<component
				:is="item.clickable ? 'button' : 'div'"
				:type="item.clickable ? 'button' : undefined"
				:aria-pressed="item.clickable ? Boolean(item.active) : undefined"
				:class="[
					'flex h-full min-h-20 w-full flex-col items-start gap-1 rounded-2xl border bg-(--fd-ui-card-bg) p-4 text-left shadow-(--fd-ui-card-shadow) transition-colors',
					item.active ? 'border-ui-primary' : 'border-(--fd-ui-card-border)',
					item.clickable ? 'cursor-pointer hover:border-ui-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-primary' : '',
				]"
				@click="item.clickable && emit('select', item)"
			>
				<span class="text-theme-xs text-ui-muted">{{ item.label }}</span>
				<Skeleton v-if="loading" width="4rem" height="var(--fd-text-xl-leading)" />
				<span v-else :class="['text-theme-xl font-semibold tabular-nums', tones[item.tone ?? 'default']]">{{ item.value }}</span>
				<!-- The hint's line is held while loading: the strip growing when the numbers arrive pushed the list down. -->
				<template v-if="item.hint">
					<Skeleton v-if="loading" width="5rem" height="var(--fd-text-xs-leading)" />
					<span v-else class="text-theme-xs text-ui-muted">{{ item.hint }}</span>
				</template>
			</component>
		</li>
	</ul>
</template>
