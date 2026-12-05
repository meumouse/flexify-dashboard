<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import { useMediaQuery } from '@/composables/useMediaQuery';
import Button from '@/ui/Button.vue';
import DescriptionList from '@/ui/DescriptionList.vue';
import Drawer from '@/ui/Drawer.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Tabs from '@/ui/Tabs.vue';
import PluginIcon from './PluginIcon.vue';
import PluginStars from './PluginStars.vue';
import { usePluginActions, usePluginInformation } from './api';
import { formatDay, formatInstalls, sectionLabel, type Plugin } from './plugins';

/**
 * "View details": the plugin's card in the directory (or in its own updater), which the legacy screen
 * shows in a thickbox — read from the API and drawn here instead. A side panel on wide screens, a
 * bottom sheet on a phone. It opens for an installed plugin and for one found in the directory; what
 * the latter can do (install, activate) comes in through the `actions` slot.
 */

const props = withDefaults(
	defineProps<{
		/** Directory slug of the card to show; `null` closes it. */
		slug: string | null;
		/** Shown as the title until the card answers. */
		name?: string;
		/** Drawn when the card has no banner. */
		icon?: string;
		/** The installed copy, when there is one: it is what can be updated from here. */
		plugin?: Plugin | null;
		/** Section to open on; the update link opens on the changelog, as core does. */
		section?: string;
	}>(),
	{ name: '', icon: '', plugin: null, section: 'description' },
);

const emit = defineEmits<{ close: [] }>();

/** What the panel shows. It keeps the last plugin after closing, so the card slides out whole. */
const current = ref({ slug: props.slug ?? '', name: props.name, icon: props.icon, plugin: props.plugin });

const phone = useMediaQuery('(max-width: 639px)');
const information = usePluginInformation(() => current.value.slug || null);
const { update } = usePluginActions();
const picked = ref<string | null>(null);

watch(
	() => [props.slug, props.name, props.icon, props.plugin] as const,
	([slug, name, icon, plugin]) => {
		if (slug !== null) {
			current.value = { slug, name, icon, plugin };
		}
	},
);

watch(
	() => props.slug,
	(slug) => {
		if (slug !== null) {
			picked.value = null;
		}
	},
);

const info = computed(() => information.data.value);
const names = computed(() => Object.keys(info.value?.sections ?? {}));
const shown = computed({
	get: () => (picked.value && names.value.includes(picked.value) ? picked.value : names.value.includes(props.section) ? props.section : (names.value[0] ?? '')),
	set: (value: string) => (picked.value = value),
});
const tabs = computed(() => names.value.map((name) => ({ value: name, label: sectionLabel(name) })));
const banner = computed(() => info.value?.banners?.low || info.value?.banners?.high || '');
const title = computed(() => htmlToText(info.value?.name || current.value.name));

const facts = computed(() =>
	info.value
		? [
				{ label: __('Version'), value: info.value.version },
				{ label: __('Last updated'), value: info.value.last_updated ? formatDay(info.value.last_updated) : '' },
				{ label: __('Requires WordPress'), value: info.value.requires },
				{ label: __('Tested up to'), value: info.value.tested },
				{ label: __('Requires PHP'), value: info.value.requires_php },
				{ label: __('Active installations'), value: info.value.active_installs ? formatInstalls(info.value.active_installs) : '' },
			].filter((fact) => fact.value)
		: [],
);

const open = computed({
	get: () => props.slug !== null,
	set: (value: boolean) => {
		if (!value) {
			emit('close');
		}
	},
});
</script>

<template>
	<Drawer v-model:open="open" :title="title" :side="phone ? 'bottom' : 'right'" width="min(42rem, 92vw)">
		<div class="fd:flex fd:flex-col fd:gap-5 fd:p-4">
			<p v-if="info?.author" class="fd:text-theme-sm fd:text-ui-muted">{{ sprintf(__('By %s'), htmlToText(info.author)) }}</p>

			<div v-if="information.isPending.value && !information.error.value" class="fd:flex fd:flex-col fd:gap-3" role="status">
				<span class="fd:sr-only">{{ __('Loading') }}</span>
				<Skeleton height="8rem" rounded="card" />
				<Skeleton :lines="6" />
			</div>

			<p v-else-if="!info" class="fd:text-theme-sm fd:text-ui-muted">{{ __('The details of this plugin could not be loaded.') }}</p>

			<template v-else>
				<img v-if="banner" :src="banner" alt="" class="fd:aspect-[772/250] fd:w-full fd:rounded-xl fd:object-cover" />
				<PluginIcon v-else :src="current.icon" :dark-src="current.plugin?.icon_dark" :size="64" />

				<div class="fd:rounded-xl fd:border fd:border-ui-border fd:p-4">
					<DescriptionList :items="facts" :columns="2" />
					<div v-if="info.num_ratings" class="fd:mt-3 fd:flex fd:items-center fd:gap-2 fd:text-theme-xs fd:text-ui-muted">
						<PluginStars :rating="info.rating" />
						{{ sprintf(__('%s ratings'), String(info.num_ratings)) }}
					</div>
				</div>

				<Tabs v-if="tabs.length > 1" v-model="shown" :tabs="tabs" :label="__('Plugin details')" />
				<!-- Cut down to safe tags by the server (`PluginManager::get_plugin_information`). -->
				<div v-if="shown" class="fd-plugin-section fd:text-theme-sm fd:text-ui-text" v-html="info.sections[shown]" />
			</template>
		</div>

		<template v-if="info?.homepage || current.plugin?.has_update || $slots.actions" #footer>
			<div class="fd:flex fd:flex-wrap fd:justify-end fd:gap-2">
				<Button v-if="info?.homepage" variant="outline" icon-end="arrow-up-right" :href="info.homepage" target="_blank">{{ __('Plugin homepage') }}</Button>
				<Button v-if="current.plugin?.has_update" icon="refresh-cw" :loading="update.isLoading.value" @click="update.mutate(current.plugin.slug)">
					{{ sprintf(__('Update to %s'), current.plugin.new_version ?? '') }}
				</Button>
				<slot name="actions" />
			</div>
		</template>
	</Drawer>
</template>

<style scoped>
/* The sections are HTML written by the plugin's author, so they carry no classes of ours. */
.fd-plugin-section :deep(:is(p, ul, ol, pre, blockquote)) {
	margin-block-end: 0.75rem;
}

.fd-plugin-section :deep(ul) {
	list-style: disc;
	padding-inline-start: 1.25rem;
}

.fd-plugin-section :deep(ol) {
	list-style: decimal;
	padding-inline-start: 1.25rem;
}

.fd-plugin-section :deep(:is(h2, h3, h4)) {
	margin-block: 1rem 0.5rem;
	font-weight: 600;
}

.fd-plugin-section :deep(a) {
	color: var(--fd-ui-link-color);
	text-decoration: underline;
}

.fd-plugin-section :deep(pre) {
	overflow-x: auto;
	padding: 0.75rem;
	border-radius: 0.5rem;
	background: var(--fd-ui-color-surface-muted, rgb(0 0 0 / 0.04));
}

.fd-plugin-section :deep(img) {
	max-width: 100%;
	height: auto;
	border-radius: 0.5rem;
}
</style>
