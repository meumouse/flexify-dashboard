<script setup lang="ts">
import { ref, watch } from 'vue';
import Icon from '@/ui/icons/Icon.vue';

/**
 * A plugin's icon, or a puzzle piece when it has none. An icon whose address stopped answering falls
 * back the same way instead of leaving a broken image in the row.
 */
const props = withDefaults(defineProps<{ src?: string; /** Drawn instead of `src` on the dark theme. */ darkSrc?: string; size?: number }>(), { src: '', darkSrc: '', size: 48 });

const broken = ref(false);

watch(
	() => props.src,
	() => (broken.value = false),
);
</script>

<template>
	<template v-if="src && !broken">
		<img :src="src" alt="" :class="['fd:shrink-0 fd:rounded-lg fd:object-cover', darkSrc ? 'fd:dark:hidden' : '']" :style="{ width: `${size}px`, height: `${size}px` }" @error="broken = true" />
		<img v-if="darkSrc" :src="darkSrc" alt="" class="fd:hidden fd:shrink-0 fd:rounded-lg fd:object-cover fd:dark:block" :style="{ width: `${size}px`, height: `${size}px` }" @error="broken = true" />
	</template>
	<span v-else aria-hidden="true" class="fd:flex fd:shrink-0 fd:items-center fd:justify-center fd:rounded-lg fd:bg-ui-surface-muted fd:text-ui-muted" :style="{ width: `${size}px`, height: `${size}px` }">
		<Icon icon="extension" :size="Math.round(size / 2)" />
	</span>
</template>
