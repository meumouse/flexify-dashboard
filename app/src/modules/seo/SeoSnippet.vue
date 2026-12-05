<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import type { SeoPreview } from './types';
import { breadcrumbOf } from './values';

/**
 * A search result as it would show the object: its address, the title and the description, each
 * cut where a result cuts it. What it shows is resolved by the SEO plugin on the server.
 */

const props = defineProps<{ preview: SeoPreview }>();

const breadcrumb = computed(() => breadcrumbOf(props.preview.url));
</script>

<template>
	<figure class="fd:m-0 fd:flex fd:flex-col fd:gap-1 fd:rounded-xl fd:border fd:border-ui-border fd:p-4" data-fd-component="seo-snippet">
		<figcaption class="fd:text-theme-xs fd:font-medium fd:text-ui-muted">{{ __('Search result preview') }}</figcaption>
		<p class="fd:truncate fd:text-theme-xs fd:text-ui-muted" data-testid="seo-snippet-url">{{ breadcrumb }}</p>
		<p class="fd:truncate fd:text-theme-lg fd:font-medium fd:text-ui-primary" data-testid="seo-snippet-title">{{ preview.title || __('(No title)') }}</p>
		<p class="fd:line-clamp-2 fd:text-theme-sm fd:text-ui-text" data-testid="seo-snippet-description">{{ preview.description || __('No description: search engines will pick a passage of the page.') }}</p>
	</figure>
</template>
