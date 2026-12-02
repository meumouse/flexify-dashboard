<script setup lang="ts">
import { RouterView } from 'vue-router';
import PageShell from '@/shell/PageShell.vue';

/** The frame of the settings screen. Its one route reads the section and the search from the address. */
</script>

<template>
	<PageShell width="full">
		<RouterView />
	</PageShell>
</template>
