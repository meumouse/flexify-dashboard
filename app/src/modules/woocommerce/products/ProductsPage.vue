<script setup lang="ts">
import PageShell from '@/shell/PageShell.vue';

/** The products screen: the catalog, the product editor or a catalog view, inside the page frame. */
</script>

<template>
	<PageShell width="full">
		<div class="fd:flex fd:flex-col fd:gap-6">
			<RouterView />
		</div>
	</PageShell>
</template>
