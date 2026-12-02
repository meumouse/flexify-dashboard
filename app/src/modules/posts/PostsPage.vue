<script setup lang="ts">
import PageShell from '@/shell/PageShell.vue';

/**
 * The posts screen inside the page frame. It has one view; the router is there so the filters live in
 * the address bar (`#/?view=draft`) the way they do on the other screens.
 */
</script>

<template>
	<PageShell width="full">
		<RouterView />
	</PageShell>
</template>
