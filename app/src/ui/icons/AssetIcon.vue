<script setup lang="ts">
import { computed } from 'vue';
import { useSessionStore } from '@/stores/session';

/**
 * An icon from the plugin's own set (`assets/icons/<name>.svg`), drawn as a CSS mask so it takes the
 * current text colour.
 *
 * The interface uses Boxicons (`Icon`). This set stays for the names people have saved: menu items
 * customised in the menu builder and favourites store names such as `photo_library` or `tune`, and
 * those must keep drawing after the move to Vue. A `data:image` URL is drawn as given.
 */
const props = withDefaults(
	defineProps<{
		name: string;
		/** CSS length; the icon is square. */
		size?: string;
		/** Accessible name; without it the icon is decorative. */
		label?: string;
	}>(),
	{ size: '1.25rem', label: undefined },
);

const session = useSessionStore();

const source = computed(() => (props.name.startsWith('data:image') ? props.name : `${session.urls.plugin || '/wp-content/plugins/flexify-dashboard/'}assets/icons/${props.name}.svg`));
</script>

<template>
	<span
		:role="label ? 'img' : undefined"
		:aria-label="label"
		:aria-hidden="label ? undefined : true"
		class="fd:block fd:shrink-0 fd:bg-current"
		:style="{
			width: size,
			height: size,
			maskImage: `url(${source})`,
			maskRepeat: 'no-repeat',
			maskPosition: 'center',
			maskSize: 'contain',
		}"
		data-fd-component="asset-icon"
	/>
</template>
