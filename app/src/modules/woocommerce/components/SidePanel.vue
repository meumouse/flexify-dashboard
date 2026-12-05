<script setup lang="ts">
import { computed } from 'vue';
import { useMediaQuery } from '@/composables/useMediaQuery';
import Drawer from '@/ui/Drawer.vue';

/**
 * The side panel of the WooCommerce screens (quick edit, the category, tag, attribute and coupon
 * forms, a product's variations): a drawer from the right on tablets and desktops, a bottom sheet on
 * phones, where a side panel would cover the whole screen anyway and the thumb reaches the bottom.
 */
const open = defineModel<boolean>('open', { default: false });

withDefaults(
	defineProps<{
		title: string;
		/** Width on wider screens. */
		width?: string;
	}>(),
	{ width: 'min(36rem, 92vw)' },
);

const phone = useMediaQuery('(max-width: 639px)');
const side = computed(() => (phone.value ? 'bottom' : 'right'));
</script>

<template>
	<Drawer v-model:open="open" :title="title" :side="side" :width="width">
		<div class="fd:p-4 fd:sm:p-5"><slot /></div>
		<template v-if="$slots.footer" #footer>
			<div class="fd:flex fd:flex-wrap fd:justify-end fd:gap-2"><slot name="footer" /></div>
		</template>
	</Drawer>
</template>
