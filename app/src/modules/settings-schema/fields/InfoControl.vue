<script setup lang="ts">
import { safeHtml } from '../../orders/orderFormat';
import type { SettingsField } from '@/shared/woo/settings';

/** A note between settings, with the formatting WooCommerce gave it (links, code). */

defineProps<{ field: SettingsField; modelValue: unknown }>();
</script>

<template>
	<!-- eslint-disable-next-line vue/no-v-html -- cleaned by safeHtml -->
	<div class="text-theme-sm text-ui-muted [&_a]:text-ui-primary [&_a]:underline" v-html="safeHtml(field.description ?? '')" />
</template>
