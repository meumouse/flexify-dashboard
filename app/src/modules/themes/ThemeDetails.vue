<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { __, sprintf } from '@/core/i18n';
import { useMediaQuery } from '@/composables/useMediaQuery';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import DescriptionList from '@/ui/DescriptionList.vue';
import Drawer from '@/ui/Drawer.vue';
import FormField from '@/ui/FormField.vue';
import Switch from '@/ui/Switch.vue';
import { useThemeActions, type Theme, type ThemesAnswer } from './api';

/**
 * The details of an installed theme, laid out as the details of a plugin are (`PluginDetails`): a side
 * panel on wide screens, a bottom sheet on a phone. Activating and deleting ask first, which is the
 * list's business, so they leave as events.
 */

const props = defineProps<{
	/** The theme to show; `null` closes the panel. */
	theme: Theme | null;
	/** What the user may do, as the `themes` routes answered. */
	can: ThemesAnswer['can'];
}>();

const emit = defineEmits<{ close: []; activate: [theme: Theme]; remove: [theme: Theme] }>();

/** What the panel shows. It keeps the last theme after closing, so the card slides out whole. */
const current = ref<Theme | null>(props.theme);

watch(
	() => props.theme,
	(theme) => {
		if (theme) {
			current.value = theme;
		}
	},
);

const phone = useMediaQuery('(max-width: 639px)');
const { setAutoUpdate } = useThemeActions();

const facts = computed(() =>
	current.value
		? [
				{ label: __('Version'), value: current.value.version },
				{ label: __('Parent theme'), value: current.value.parent },
				{ label: __('Update available'), value: current.value.update?.version ?? '' },
			].filter((fact) => fact.value)
		: [],
);

const canActivate = computed(() => !!current.value && !current.value.active && !current.value.error);
const canRemove = computed(() => !!current.value && props.can.delete && !current.value.in_use);

const open = computed({
	get: () => props.theme !== null,
	set: (value: boolean) => {
		if (!value) {
			emit('close');
		}
	},
});
</script>

<template>
	<Drawer v-model:open="open" :title="current?.name ?? ''" :side="phone ? 'bottom' : 'right'" width="min(42rem, 92vw)">
		<div v-if="current" class="fd:flex fd:flex-col fd:gap-5 fd:p-4" data-testid="theme-details">
			<p v-if="current.author" class="fd:text-theme-sm fd:text-ui-muted">{{ sprintf(__('By %s'), current.author) }}</p>

			<img v-if="current.screenshot" :src="current.screenshot" alt="" class="fd:w-full fd:rounded-xl fd:border fd:border-ui-border" />

			<div class="fd:rounded-xl fd:border fd:border-ui-border fd:p-4">
				<DescriptionList :items="facts" :columns="2" />
			</div>

			<p v-if="current.error" class="fd:text-theme-sm fd:text-ui-danger">{{ current.error }}</p>
			<p class="fd:text-theme-sm fd:text-ui-text">{{ current.description || __('This theme has no description.') }}</p>
			<p v-if="current.tags.length" class="fd:flex fd:flex-wrap fd:gap-2">
				<Badge v-for="tag in current.tags" :key="tag" tone="neutral">{{ tag }}</Badge>
			</p>

			<FormField v-if="can.update" :label="__('Update automatically')" :hint="__('WordPress installs new versions of this theme by itself.')" inline>
				<Switch
					:model-value="current.auto_update"
					:disabled="setAutoUpdate.isLoading.value"
					@update:model-value="(enabled: boolean) => current && setAutoUpdate.mutate({ stylesheet: current.stylesheet, enabled })"
				/>
			</FormField>
		</div>

		<template v-if="current && (canRemove || canActivate || current.customize_url)" #footer>
			<div class="fd:flex fd:flex-wrap fd:justify-end fd:gap-2">
				<Button v-if="canRemove" variant="outline" class="fd:text-ui-danger" icon="trash" @click="emit('remove', current)">{{ __('Delete') }}</Button>
				<Button v-if="current.customize_url" variant="outline" icon="palette" :href="current.customize_url">{{ current.block_theme ? __('Edit site') : __('Customize') }}</Button>
				<Button v-if="canActivate" @click="emit('activate', current)">{{ __('Activate') }}</Button>
			</div>
		</template>
	</Drawer>
</template>
