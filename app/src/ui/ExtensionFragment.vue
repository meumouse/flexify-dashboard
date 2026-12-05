<script setup lang="ts">
/**
 * What another plugin printed, for reading, on a hook of the native screen, drawn in the place the
 * panel's screen reserves for that hook. Renders nothing when nothing was printed.
 *
 * The markup is the plugin's, cut down by the server to formatting, links, images and tables
 * (`Rest\ScreenFragments`): nothing here runs a script or wires a control.
 */
withDefaults(
	defineProps<{
		/** Name of the slot: the hook, as the server names it. */
		name: string;
		/** What the plugin printed. */
		html?: string;
		/** The element to draw: `li` inside a list, `div` anywhere else. */
		as?: string;
	}>(),
	{ html: '', as: 'div' },
);
</script>

<template>
	<!-- eslint-disable vue/no-v-html -- cut down by wp_kses on the server (Rest\Fragment) -->
	<component
		:is="as"
		v-if="html"
		class="fd:min-w-0 fd:break-words fd:text-theme-sm fd:text-ui-muted fd:[&_a]:text-ui-primary fd:[&_a]:underline fd:[&_dt]:font-medium fd:[&_h2]:mb-1 fd:[&_h2]:font-semibold fd:[&_h2]:text-ui-text fd:[&_h3]:mb-1 fd:[&_h3]:font-semibold fd:[&_h3]:text-ui-text fd:[&_h4]:mb-1 fd:[&_h4]:font-semibold fd:[&_h4]:text-ui-text fd:[&_img]:h-auto fd:[&_img]:max-w-full fd:[&_p]:my-1 fd:[&_strong]:text-ui-text fd:[&_table]:w-full fd:[&_td]:py-1 fd:[&_td]:pe-3 fd:[&_td]:align-top fd:[&_td:last-child]:pe-0 fd:[&_td:last-child]:text-right fd:[&_td:last-child]:text-ui-text fd:[&_th]:py-1 fd:[&_th]:pe-3 fd:[&_th]:text-left fd:[&_th]:font-medium fd:[&_ul]:list-disc fd:[&_ul]:ps-5"
		:data-extension-slot="name"
		data-fd-component="extension-fragment"
		v-html="html"
	/>
</template>
