<script setup lang="ts">
import PageShell from '@/shell/PageShell.vue';
import StoreNav from '../components/StoreNav.vue';

/** The subscriptions screen: the list or a subscription, inside the page frame. */
</script>

<template>
	<PageShell width="full">
		<div class="flex flex-col gap-6">
			<StoreNav />
			<RouterView />
		</div>
	</PageShell>
</template>
