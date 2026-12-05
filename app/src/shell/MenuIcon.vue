<script setup lang="ts">
import AssetIcon from '@/ui/icons/AssetIcon.vue';
import type { MenuItem } from '@/shared/menu/types';

/**
 * The icon of a top-level menu item, in the three forms WordPress accepts plus the one the menu
 * builder adds.
 *
 * A menu registered without an icon is painted by the plugin that registered it, from its own
 * stylesheet — so the holder keeps the id and the classes WordPress would have used
 * (`wp-menu-image dashicons-before`, `#<id>-icon`), and that CSS still finds it.
 */
defineProps<{ item: MenuItem }>();
</script>

<template>
	<AssetIcon v-if="item.settings?.icon" :name="item.settings.icon" size="1.375rem" />
	<img v-else-if="item.icon?.kind === 'image'" :src="item.icon.value" alt="" aria-hidden="true" class="fd:size-5 fd:object-contain fd:opacity-80" />
	<span
		v-else
		:id="item.id ? `${item.id}-icon` : undefined"
		aria-hidden="true"
		:class="['wp-menu-image dashicons-before fd:flex fd:size-6 fd:items-center fd:justify-center', item.icon?.kind === 'dashicon' ? item.icon.value : '']"
	/>
</template>
