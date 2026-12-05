<script setup lang="ts">
import { computed } from 'vue';
import { __, sprintf } from '@/core/i18n';
import { starFill, starsOf } from './plugins';

/**
 * A directory rating as five stars, filled as far as the rating goes (4.6 fills 60% of the fifth),
 * and read as "4.6 out of 5".
 */
const props = defineProps<{ rating?: number | null }>();

const STAR = 'M12 2.5l2.94 5.96 6.58.96-4.76 4.64 1.12 6.55L12 17.52l-5.88 3.09 1.12-6.55L2.48 9.42l6.58-.96L12 2.5z';

const stars = computed(() => starsOf(props.rating));
const label = computed(() => sprintf(__('%s out of 5'), stars.value.toLocaleString(document.documentElement.lang || undefined)));
</script>

<template>
	<span class="fd:flex fd:items-center fd:gap-0.5" role="img" :aria-label="label">
		<span v-for="index in 5" :key="index" class="fd:relative fd:size-4 fd:shrink-0">
			<svg viewBox="0 0 24 24" class="fd:absolute fd:inset-0 fd:size-4 fd:fill-none fd:stroke-ui-muted" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true">
				<path :d="STAR" />
			</svg>
			<!-- The filled star is clipped to its share, so a partial star is yellow up to the rating. -->
			<span v-if="starFill(stars, index) > 0" class="fd:absolute fd:inset-y-0 fd:start-0 fd:overflow-hidden" :style="{ width: `${starFill(stars, index) * 100}%` }">
				<svg viewBox="0 0 24 24" class="fd:size-4 fd:max-w-none fd:fill-ui-rating fd:stroke-ui-rating-edge" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true">
					<path :d="STAR" />
				</svg>
			</span>
		</span>
	</span>
</template>
