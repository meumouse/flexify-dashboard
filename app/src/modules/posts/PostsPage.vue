<script setup lang="ts">
import PageShell from '@/shell/PageShell.vue';

/**
 * The posts screen inside the page frame: the list, with its filters in the address bar
 * (`#/?view=draft`), the revisions of a post and the editor of a blog post.
 */
</script>

<template>
	<PageShell width="full">
		<RouterView />
	</PageShell>
</template>
