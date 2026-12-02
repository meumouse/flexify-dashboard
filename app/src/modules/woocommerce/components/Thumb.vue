<script setup lang="ts">
import Icon from '@/ui/icons/Icon.vue';

/**
 * A product or item picture in a square, or an icon in its place when there is none. Decorative:
 * the name next to it says what it is.
 */
withDefaults(
	defineProps<{
		src?: string | null;
		/** Icon shown without a picture. */
		icon?: string;
		/** Tailwind size class of the square. */
		size?: string;
	}>(),
	{ src: '', icon: 'image', size: 'size-12' },
);
</script>

<template>
	<span :class="['flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-ui-surface-muted text-ui-muted', size]">
		<img v-if="src" :src="src" alt="" class="size-full object-cover" loading="lazy" />
		<Icon v-else :icon="icon" :size="20" />
	</span>
</template>
