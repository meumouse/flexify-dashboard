<script setup lang="ts">
import { RouterView } from 'vue-router';
import PageShell from '@/shell/PageShell.vue';

/** The users screen: the list, and one user's page stacked on top of it. */
</script>

<template>
	<PageShell width="full">
		<RouterView />
	</PageShell>
</template>
