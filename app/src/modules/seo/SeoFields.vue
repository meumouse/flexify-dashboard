<script setup lang="ts">
import { computed, ref } from 'vue';
import { useMediaPicker } from '@/composables/useMediaPicker';
import { __, sprintf } from '@/core/i18n';
import Badge, { type BadgeTone } from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Checkbox from '@/ui/Checkbox.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Switch from '@/ui/Switch.vue';
import Tabs from '@/ui/Tabs.vue';
import Textarea from '@/ui/Textarea.vue';
import SeoSnippet from './SeoSnippet.vue';
import { ROBOTS_FLAGS, type SeoScore, type SeoSectionName } from './types';
import type { SeoSection } from './useSeoSection';
import { DESCRIPTION_LENGTH, TITLE_LENGTH, flagsEditable, lengthTone } from './values';

/**
 * The fields of the site's SEO plugin inside the form that edits an object. The values are the
 * form's (`useSeoSection`), which decides when they are saved; this only draws them.
 */

const props = defineProps<{
	seo: SeoSection;
	/** Address of the plugin's own editor of the object, for what is not edited here. */
	classicUrl?: string;
	/** A heading over the fields, where they are a part of a longer form and not a card of their own. */
	heading?: string;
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

const scoreTones: Record<SeoScore['band'], BadgeTone> = { good: 'success', ok: 'warning', bad: 'danger', none: 'neutral' };

/** A score as its badge says it. */
function scoreText(score: SeoScore): string {
	return score.value === null
		? sprintf(/* translators: %s: name of a score, e.g. "SEO score" */ __('%s: not analysed'), score.label)
		: sprintf(/* translators: 1: name of a score, e.g. "SEO score", 2: the score, from 0 to 100 */ __('%1$s: %2$d of 100'), score.label, score.value);
}

/** The parts of the form, in the order of the plugins' own editors; only the ones this user edits. */
const tabs = computed(() =>
	(
		[
			{ value: 'general', label: __('General') },
			{ value: 'advanced', label: __('Advanced') },
			{ value: 'social', label: __('Social') },
		] satisfies { value: SeoSectionName; label: string }[]
	).filter((tab) => props.seo.sections.value[tab.value]),
);

const chosenTab = ref<string>('general');
/** The part on screen: the first one while the chosen is not among the user's. */
const tab = computed({
	get: () => (tabs.value.some((item) => item.value === chosenTab.value) ? chosenTab.value : (tabs.value[0]?.value ?? 'general')),
	set: (value: string) => {
		chosenTab.value = value;
	},
});

const indexOptions = computed(() => [
	{ value: 'default', label: __('Default of the content type') },
	{ value: 'index', label: __('Show in search results') },
	{ value: 'noindex', label: __('Hide from search results') },
]);

const flagLabels: Record<(typeof ROBOTS_FLAGS)[number], { label: string; description: string }> = {
	nofollow: { label: __('No follow'), description: __('Search engines do not follow the links of the page.') },
	noarchive: { label: __('No archive'), description: __('Search engines keep no cached copy of the page.') },
	nosnippet: { label: __('No snippet'), description: __('Results show no passage of the page.') },
	noimageindex: { label: __('No image index'), description: __('The images of the page are left out of image search.') },
};

/** Under a default that covers every directive the flags are the content type's, not the object's. */
const flagsLocked = computed(() => !flagsEditable(draft.value.robots.index, props.seo.features.value.robots_inherit));

const pickMedia = useMediaPicker();

async function chooseImage(): Promise<void> {
	const [image] = await pickMedia({ title: __('Image for social networks'), type: 'image' });

	if (image) {
		draft.value.social.image = image.url;
		draft.value.social.image_id = image.id;
	}
}

function removeImage(): void {
	draft.value.social.image = '';
	draft.value.social.image_id = 0;
}
</script>

<template>
	<div :class="['fd:flex fd:flex-col fd:gap-5', heading ? 'fd:border-t fd:border-ui-border fd:pt-4' : '']" data-fd-component="seo-fields" :data-seo-plugin="seo.plugin.value?.id">
		<h3 v-if="heading" class="fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ heading }}</h3>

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

			<!-- None of the plugins scores on the server: this is what its own editor last found. -->
			<div v-if="seo.scores.value.length" class="fd:flex fd:flex-col fd:gap-2" data-testid="seo-scores">
				<ul class="fd:m-0 fd:flex fd:list-none fd:flex-wrap fd:gap-2 fd:p-0" :aria-label="__('Scores')">
					<li v-for="score in seo.scores.value" :key="score.id" class="fd:m-0"><Badge :tone="scoreTones[score.band]" :data-score="score.id">{{ scoreText(score) }}</Badge></li>
				</ul>
				<p class="fd:text-theme-xs fd:text-ui-muted">
					{{ sprintf(/* translators: %s: name of the SEO plugin */ __('The analysis runs in the editor of %s: the score is the one of the last time the item was saved there.'), pluginName) }}
				</p>
			</div>

			<Tabs v-model="tab" :tabs="tabs" :label="__('SEO settings')">
				<template #default="{ active }">
					<div v-if="active === 'general'" class="fd:flex fd:flex-col fd:gap-5" data-testid="seo-general">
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
					</div>

					<div v-else-if="active === 'advanced'" class="fd:flex fd:flex-col fd:gap-5" data-testid="seo-advanced">
						<FormField :label="__('Canonical URL')" :hint="__('Left empty, it is the address of the page itself.')">
							<Input v-model="draft.canonical" type="url" :placeholder="seo.preview.value.url" data-testid="seo-canonical" />
						</FormField>

						<FormField :label="__('Search engines')" :hint="__('Whether this page may show in search results.')">
							<Select v-model="draft.robots.index" :options="indexOptions" data-testid="seo-index" />
						</FormField>

						<fieldset v-if="seo.features.value.robots_flags" class="fd:m-0 fd:flex fd:min-w-0 fd:flex-col fd:gap-3 fd:border-0 fd:p-0" data-testid="seo-robots-flags">
							<legend class="fd:mb-3 fd:p-0 fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ __('Robots directives') }}</legend>
							<Checkbox v-for="flag in ROBOTS_FLAGS" :key="flag" v-model="draft.robots[flag]" :label="flagLabels[flag].label" :description="flagLabels[flag].description" :disabled="flagsLocked" />
							<p v-if="flagsLocked" class="fd:text-theme-xs fd:text-ui-muted">{{ __('With the default of the content type, the directives are the ones set for it in the SEO plugin.') }}</p>
						</fieldset>
					</div>

					<div v-else-if="active === 'social'" class="fd:flex fd:flex-col fd:gap-5" data-testid="seo-social">
						<FormField :label="__('Social title')" :hint="__('Left empty, a shared link shows the SEO title.')">
							<Input v-model="draft.social.title" data-testid="seo-social-title" />
						</FormField>

						<FormField :label="__('Social description')" :hint="__('Left empty, a shared link shows the meta description.')">
							<Textarea v-model="draft.social.description" :rows="3" data-testid="seo-social-description" />
						</FormField>

						<div class="fd:flex fd:flex-col fd:gap-2">
							<p class="fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ __('Social image') }}</p>
							<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3">
								<img v-if="draft.social.image" :src="draft.social.image" alt="" class="fd:h-16 fd:w-28 fd:shrink-0 fd:rounded-lg fd:border fd:border-ui-border fd:object-cover" data-testid="seo-social-image" />
								<span class="fd:flex fd:gap-2">
									<Button variant="outline" size="sm" icon="image" @click="chooseImage">{{ draft.social.image ? __('Replace') : __('Choose an image') }}</Button>
									<Button v-if="draft.social.image" variant="ghost" size="sm" icon="x" @click="removeImage">{{ __('Remove') }}</Button>
								</span>
							</div>
							<p class="fd:text-theme-xs fd:text-ui-muted">{{ __('Left empty, a shared link shows the featured image.') }}</p>
						</div>
					</div>
				</template>
			</Tabs>

			<p class="fd:text-theme-xs fd:text-ui-muted">{{ sprintf(/* translators: %s: name of the SEO plugin */ __('These fields are stored by %s.'), pluginName) }}</p>
		</template>
	</div>
</template>
