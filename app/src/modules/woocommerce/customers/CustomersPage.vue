<script setup lang="ts">
import PageShell from '@/shell/PageShell.vue';

/** The customers screen: the list or a customer, inside the page frame. */
</script>

<template>
	<PageShell width="full">
		<div class="flex flex-col gap-6">
			<RouterView />
		</div>
	</PageShell>
</template>
