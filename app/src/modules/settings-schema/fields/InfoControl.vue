<script setup lang="ts">
import { safeHtml } from '@/core/html';
import type { SettingsField } from '@/shared/settings/schema';

/**
 * A note between settings, with the formatting WooCommerce gave it (links, code). Some extensions
 * (Subscriptions) put the note in the label and leave the description empty; it shows either way.
 */

defineProps<{ field: SettingsField; modelValue: unknown }>();
</script>

<template>
	<!-- eslint-disable-next-line vue/no-v-html -- cleaned by safeHtml -->
	<div class="fd:text-theme-sm fd:text-ui-muted fd:[&_a]:text-ui-primary fd:[&_a]:underline" v-html="safeHtml(field.description || field.label || '')" />
</template>
