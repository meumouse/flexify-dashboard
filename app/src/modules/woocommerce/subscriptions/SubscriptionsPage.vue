<script setup lang="ts">
import PageShell from '@/shell/PageShell.vue';

/** The subscriptions screen: the list or a subscription, inside the page frame. */
</script>

<template>
	<PageShell width="full">
		<div class="fd:flex fd:flex-col fd:gap-6">
			<RouterView />
		</div>
	</PageShell>
</template>
