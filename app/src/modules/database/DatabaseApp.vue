<script setup lang="ts">
import { RouterView } from 'vue-router';
import PageShell from '@/shell/PageShell.vue';

/** The database explorer. One view; the chosen table and tab are in the address. */
</script>

<template>
	<PageShell width="full">
		<RouterView />
	</PageShell>
</template>
