<script setup lang="ts">
import PageShell from '@/shell/PageShell.vue';

/** The orders screen: the list or the board, an order, its editor or its printed sheet, inside the page frame. */
</script>

<template>
	<PageShell width="full">
		<div class="fd:flex fd:flex-col fd:gap-6">
			<RouterView />
		</div>
	</PageShell>
</template>
