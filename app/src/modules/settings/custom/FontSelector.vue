<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { __ } from '@/core/i18n';
import { useMediaPicker } from '@/composables/useMediaPicker';
import Button from '@/ui/Button.vue';
import Checkbox from '@/ui/Checkbox.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Select from '@/ui/Select.vue';
import { DEFAULT_FONT_WEIGHTS, FONT_WEIGHTS, GOOGLE_FONTS, googleFontUrl, toggleWeight, type Settings } from '../schema';
import type { CustomRenderProps } from './types';

/**
 * The admin's font: the one the plugin ships, a Google family, a stylesheet of one's own, or a font
 * file from the media library. Three keys move together (`custom_font_source`, `_family`, `_url`).
 */
const props = defineProps<CustomRenderProps>();
const emit = defineEmits<{ change: [patch: Settings] }>();

const pickMedia = useMediaPicker();
const source = computed(() => String(props.settings.custom_font_source || 'system'));
const family = computed(() => String(props.settings.custom_font_family ?? ''));
const url = computed(() => String(props.settings.custom_font_url ?? ''));
const weights = ref<string[]>([...DEFAULT_FONT_WEIGHTS]);

const sources = computed(() => [
	{ value: 'system', label: __('The one the plugin ships with') },
	{ value: 'google', label: __('Google Fonts') },
	{ value: 'url', label: __('A stylesheet of my own') },
	{ value: 'upload', label: __('A font file I upload') },
]);

const families = computed(() => [{ value: '', label: __('Choose a font') }, ...GOOGLE_FONTS.map((name) => ({ value: name, label: name }))]);

function chooseFamily(next: string): void {
	emit('change', { custom_font_family: next, custom_font_url: next ? googleFontUrl(next, weights.value) : '' });
}

function toggle(weight: string): void {
	weights.value = toggleWeight(weights.value, weight);
	emit('change', { custom_font_url: family.value ? googleFontUrl(family.value, weights.value) : '' });
}

async function chooseFile(): Promise<void> {
	const [file] = await pickMedia({ title: __('Choose a font file'), type: '' });

	if (file) {
		emit('change', { custom_font_url: file.url });
	}
}

// The chosen font is loaded here too, so the preview is the font itself and not a guess.
let preview: HTMLLinkElement | null = null;

watch(
	[source, family, weights],
	([from, name, chosen]) => {
		preview?.remove();
		preview = null;

		if (from !== 'google' || !name) {
			return;
		}

		preview = document.createElement('link');
		preview.rel = 'stylesheet';
		preview.href = googleFontUrl(name, chosen);
		document.head.appendChild(preview);
	},
	{ immediate: true },
);

onBeforeUnmount(() => preview?.remove());
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-4">
		<Select
			:model-value="source"
			:options="sources"
			:aria-label="__('Where the font comes from')"
			class="fd:w-full fd:sm:max-w-xs"
			@update:model-value="(next: string) => emit('change', { custom_font_source: next })"
		/>

		<template v-if="source === 'google'">
			<Select :model-value="family" :options="families" :aria-label="__('Font')" class="fd:w-full fd:sm:max-w-xs" @update:model-value="chooseFamily" />

			<FormField :label="__('Weights')" group>
				<div class="fd:flex fd:flex-wrap fd:gap-x-4 fd:gap-y-2">
					<Checkbox v-for="weight in FONT_WEIGHTS" :key="weight" :model-value="weights.includes(weight)" :label="weight" @update:model-value="toggle(weight)" />
				</div>
			</FormField>

			<p v-if="family" class="fd:rounded-xl fd:border fd:border-ui-border fd:p-4 fd:text-theme-xl fd:text-ui-text" :style="{ fontFamily: `'${family}', sans-serif` }">
				{{ __('The quick brown fox jumps over the lazy dog') }}
			</p>
		</template>

		<FormField v-if="source === 'url'" :label="__('Stylesheet address')" class="fd:w-full fd:sm:max-w-xl">
			<Input :model-value="url" type="url" placeholder="https://example.com/fonts.css" @update:model-value="(value: string | number) => emit('change', { custom_font_url: String(value) })" />
		</FormField>

		<div v-if="source === 'upload'" class="fd:flex fd:flex-col fd:gap-2 fd:sm:flex-row fd:sm:items-end">
			<FormField :label="__('Font file')" class="fd:w-full fd:sm:max-w-xl">
				<Input :model-value="url" type="url" placeholder="https://…/font.woff2" @update:model-value="(value: string | number) => emit('change', { custom_font_url: String(value) })" />
			</FormField>
			<Button variant="outline" size="sm" icon="arrow-out-up-square-half" class="fd:self-start fd:sm:self-auto" @click="chooseFile">{{ __('Choose') }}</Button>
		</div>

		<FormField v-if="source !== 'system'" :label="__('Font family name')" :hint="__('The name the stylesheet gives it.')" class="fd:w-full fd:sm:max-w-sm">
			<Input :model-value="family" @update:model-value="(value: string | number) => emit('change', { custom_font_family: String(value) })" />
		</FormField>
	</div>
</template>
