<script setup lang="ts">
import { RouterView } from 'vue-router';
import PageShell from '@/shell/PageShell.vue';

/** The plugins screen. One view; the router only keeps the view and the search in the address. */
</script>

<template>
	<PageShell width="full">
		<RouterView />
	</PageShell>
</template>
