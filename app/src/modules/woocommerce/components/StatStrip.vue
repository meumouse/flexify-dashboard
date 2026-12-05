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
	default: 'fd:text-ui-text',
	success: 'fd:text-ui-success',
	warning: 'fd:text-ui-warning',
	danger: 'fd:text-ui-danger',
	info: 'fd:text-ui-info',
};
</script>

<template>
	<ul class="fd:grid fd:grid-cols-2 fd:gap-3 fd:@3xl:grid-cols-4" :aria-label="label" data-fd-component="stat-strip">
		<li v-for="item in items" :key="item.key">
			<component
				:is="item.clickable ? 'button' : 'div'"
				:type="item.clickable ? 'button' : undefined"
				:aria-pressed="item.clickable ? Boolean(item.active) : undefined"
				:class="[
					'fd:flex fd:h-full fd:min-h-20 fd:w-full fd:flex-col fd:items-start fd:gap-1 fd:rounded-2xl fd:border fd:bg-(--fd-ui-card-bg) fd:p-4 fd:text-left fd:shadow-(--fd-ui-card-shadow) fd:transition-colors',
					item.active ? 'fd:border-ui-primary' : 'fd:border-(--fd-ui-card-border)',
					item.clickable ? 'fd:cursor-pointer fd:hover:border-ui-primary fd:focus-visible:outline-2 fd:focus-visible:outline-offset-2 fd:focus-visible:outline-ui-primary' : '',
				]"
				@click="item.clickable && emit('select', item)"
			>
				<span class="fd:text-theme-xs fd:text-ui-muted">{{ item.label }}</span>
				<Skeleton v-if="loading" width="4rem" height="var(--fd-text-xl-leading)" />
				<span v-else :class="['fd:text-theme-xl fd:font-semibold fd:tabular-nums', tones[item.tone ?? 'default']]">{{ item.value }}</span>
				<!-- The hint's line is held while loading: the strip growing when the numbers arrive pushed the list down. -->
				<template v-if="item.hint">
					<Skeleton v-if="loading" width="5rem" height="var(--fd-text-xs-leading)" />
					<span v-else class="fd:text-theme-xs fd:text-ui-muted">{{ item.hint }}</span>
				</template>
			</component>
		</li>
	</ul>
</template>
