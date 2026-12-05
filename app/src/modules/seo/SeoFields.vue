<script setup lang="ts">
import { computed } from 'vue';
import { __, sprintf } from '@/core/i18n';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Switch from '@/ui/Switch.vue';
import Textarea from '@/ui/Textarea.vue';
import SeoSnippet from './SeoSnippet.vue';
import type { SeoSection } from './useSeoSection';
import { DESCRIPTION_LENGTH, TITLE_LENGTH, lengthTone } from './values';

/**
 * The fields of the site's SEO plugin inside the form that edits an object. The values are the
 * form's (`useSeoSection`), which decides when they are saved; this only draws them.
 */

const props = defineProps<{
	seo: SeoSection;
	/** Address of the plugin's own editor of the object, for what is not edited here. */
	classicUrl?: string;
}>();

const draft = computed(() => props.seo.draft.value);
const pluginName = computed(() => props.seo.plugin.value?.name ?? '');

/** Static class names only: Tailwind scans the source and can't see classes built at runtime. */
const tones = { empty: 'fd:text-ui-muted', short: 'fd:text-ui-warning', good: 'fd:text-ui-success', long: 'fd:text-ui-danger' };

/** How much of a text a result would show, counted on the text with its variables resolved. */
function counter(text: string, limit: number): { label: string; tone: string } {
	return {
		label: sprintf(/* translators: 1: number of characters, 2: where search engines cut the text */ __('%1$d of %2$d characters'), text.length, limit),
		tone: tones[lengthTone(text.length, limit)],
	};
}

const titleCounter = computed(() => counter(props.seo.preview.value.title, TITLE_LENGTH));
const descriptionCounter = computed(() => counter(props.seo.preview.value.description, DESCRIPTION_LENGTH));

const keywordHint = computed(() =>
	props.seo.plugin.value?.id === 'rank-math' ? __('Separate keywords with commas; the first is the main one.') : __('The search this page should answer.'),
);
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-5" data-fd-component="seo-fields" :data-seo-plugin="seo.plugin.value?.id">
		<!-- The height of the preview and the first field: what arrives does not push the page. -->
		<Skeleton v-if="seo.state.value === 'loading'" height="6.5rem" rounded="card" />

		<Notice v-else-if="seo.state.value === 'unsupported'" tone="info" :title="sprintf(/* translators: %s: name of the SEO plugin */ __('Edited in %s'), pluginName)" data-testid="seo-unsupported">
			{{ sprintf(/* translators: %s: name of the SEO plugin */ __('The SEO of this item is managed by %s and is not edited from here.'), pluginName) }}
			<Link v-if="classicUrl" :href="classicUrl">{{ __('Open the classic screen') }}</Link>
		</Notice>

		<template v-else-if="seo.state.value === 'ready'">
			<Notice v-if="seo.others.value.length" tone="warning" :title="__('More than one SEO plugin is active')" data-testid="seo-others">
				{{
					sprintf(
						/* translators: 1: name of the SEO plugin in use, 2: names of the other SEO plugins */
						__('These fields are the ones of %1$s. %2$s is active too and prints its own tags: keep only one of them.'),
						pluginName,
						seo.others.value.join(', '),
					)
				}}
			</Notice>

			<SeoSnippet :preview="seo.preview.value" />

			<template v-if="seo.sections.value.general">
				<FormField :label="__('SEO title')" :hint="__('Left empty, it follows the template of the SEO plugin.')">
					<Input v-model="draft.title" :placeholder="seo.templates.value.title" data-testid="seo-title" />
				</FormField>
				<p :class="['fd:-mt-3 fd:text-theme-xs', titleCounter.tone]" data-testid="seo-title-counter">{{ titleCounter.label }}</p>

				<FormField :label="__('Meta description')" :hint="__('Left empty, search engines get the excerpt or the start of the text.')">
					<Textarea v-model="draft.description" :rows="3" :placeholder="seo.templates.value.description" data-testid="seo-description" />
				</FormField>
				<p :class="['fd:-mt-3 fd:text-theme-xs', descriptionCounter.tone]" data-testid="seo-description-counter">{{ descriptionCounter.label }}</p>

				<FormField v-if="seo.features.value.focus_keyword" :label="__('Focus keyword')" :hint="keywordHint">
					<Input v-model="draft.focus_keyword" data-testid="seo-focus-keyword" />
				</FormField>

				<FormField v-if="seo.features.value.cornerstone" :label="__('Cornerstone content')" inline>
					<Switch v-model="draft.cornerstone" data-testid="seo-cornerstone" />
				</FormField>
			</template>

			<p class="fd:text-theme-xs fd:text-ui-muted">{{ sprintf(/* translators: %s: name of the SEO plugin */ __('These fields are stored by %s.'), pluginName) }}</p>
		</template>
	</div>
</template>
