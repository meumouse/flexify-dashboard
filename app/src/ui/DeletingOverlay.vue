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
	<span class="fd-deleting-stripe fd:absolute fd:inset-x-0 fd:top-0 fd:h-1 fd:overflow-hidden fd:bg-ui-danger/15" aria-hidden="true">
		<span class="fd:block fd:h-full fd:w-1/3 fd:bg-ui-danger" />
	</span>
	<div class="fd:absolute fd:inset-0 fd:flex fd:items-center fd:justify-center fd:p-3" role="status" data-fd-component="deleting-overlay">
		<span class="fd:flex fd:min-w-0 fd:items-center fd:gap-2 fd:rounded-full fd:border fd:border-ui-border fd:bg-ui-surface fd:px-4 fd:py-2 fd:text-theme-sm fd:font-medium fd:text-ui-danger fd:shadow-sm">
			<Spinner :size="16" />
			<span class="fd:truncate">{{ label }}</span>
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
