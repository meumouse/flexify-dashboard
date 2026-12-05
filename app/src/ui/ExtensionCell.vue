<script setup lang="ts">
import Skeleton from './Skeleton.vue';

/**
 * A table cell another plugin printed for a column it added to the list.
 *
 * The markup is the plugin's, cut down by the server to formatting, links and images
 * (`Rest\ListExtensions`): nothing here runs a script or wires a control.
 */
defineProps<{
	/** The plugin's key of the column. */
	column: string;
	/** What the plugin printed; `undefined` while it has not arrived, empty when it printed nothing. */
	html?: string;
	/** Whether cells are being fetched: a cell not there yet shows a skeleton instead of a dash. */
	loading?: boolean;
}>();
</script>

<template>
	<!-- eslint-disable-next-line vue/no-v-html -- cut down by wp_kses on the server (Rest\ListExtensions) -->
	<span v-if="html" class="fd:block fd:text-theme-sm fd:[&_a]:text-ui-primary fd:[&_a]:underline fd:[&_img]:max-h-10 fd:[&_img]:w-auto" :data-extension-column="column" data-fd-component="extension-cell" v-html="html" />
	<Skeleton v-else-if="html === undefined && loading" />
	<span v-else aria-hidden="true">—</span>
</template>
