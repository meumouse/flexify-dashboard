<script setup lang="ts">
import Spinner from './Spinner.vue';

/**
 * What a card shows while the thing it stands for is being deleted: a stripe running along its top
 * and a pill in its middle saying so, announced as a status. The card positions it (`relative`) and
 * fades its own content, made `inert`, underneath.
 */
defineProps<{
	/** What is going on, in full: "Deleting Hello Dolly…". */
	label: string;
}>();
</script>

<template>
	<span class="fd-deleting-stripe absolute inset-x-0 top-0 h-1 overflow-hidden bg-ui-danger/15" aria-hidden="true">
		<span class="block h-full w-1/3 bg-ui-danger" />
	</span>
	<div class="absolute inset-0 flex items-center justify-center p-3" role="status" data-fd-component="deleting-overlay">
		<span class="flex min-w-0 items-center gap-2 rounded-full border border-ui-border bg-ui-surface px-4 py-2 text-theme-sm font-medium text-ui-danger shadow-sm">
			<Spinner :size="16" />
			<span class="truncate">{{ label }}</span>
		</span>
	</div>
</template>

<style scoped>
.fd-deleting-stripe > span {
	animation: fd-deleting-stripe 1.1s ease-in-out infinite;
}

@keyframes fd-deleting-stripe {
	from {
		translate: -100% 0;
	}

	to {
		translate: 300% 0;
	}
}

@media (prefers-reduced-motion: reduce) {
	.fd-deleting-stripe > span {
		width: 100%;
		animation: none;
		opacity: 0.6;
	}
}
</style>
