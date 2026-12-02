<script setup lang="ts">
import { ref, watch } from 'vue';
import Icon from '@/ui/icons/Icon.vue';

/**
 * A plugin's icon, or a puzzle piece when it has none. An icon whose address stopped answering falls
 * back the same way instead of leaving a broken image in the row.
 */
const props = withDefaults(defineProps<{ src?: string; size?: number }>(), { src: '', size: 48 });

const broken = ref(false);

watch(
	() => props.src,
	() => (broken.value = false),
);
</script>

<template>
	<img v-if="src && !broken" :src="src" alt="" class="shrink-0 rounded-lg object-cover" :style="{ width: `${size}px`, height: `${size}px` }" @error="broken = true" />
	<span v-else aria-hidden="true" class="flex shrink-0 items-center justify-center rounded-lg bg-ui-surface-muted text-ui-muted" :style="{ width: `${size}px`, height: `${size}px` }">
		<Icon icon="extension" :size="Math.round(size / 2)" />
	</span>
</template>
