<script setup lang="ts">
import { __, sprintf } from '@/core/i18n';
import { useMediaPicker } from '@/composables/useMediaPicker';
import Button from '@/ui/Button.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';

/**
 * An image setting: its address, typed or picked from the media library the site already has, with
 * a thumbnail of what it points to.
 */
const props = withDefaults(
	defineProps<{
		/** Accessible name of the address field. */
		label: string;
		placeholder?: string;
	}>(),
	{ placeholder: '' },
);

const model = defineModel<string>({ default: '' });
const pickMedia = useMediaPicker();

async function choose(): Promise<void> {
	const [image] = await pickMedia({ title: __('Choose an image'), type: 'image' });

	if (image) {
		model.value = image.url;
	}
}
</script>

<template>
	<div class="flex flex-wrap items-center gap-2 sm:flex-nowrap">
		<img v-if="model" :src="model" alt="" aria-hidden="true" class="size-10 shrink-0 rounded-lg object-cover" />
		<Input
			:model-value="model"
			type="url"
			:placeholder="props.placeholder || undefined"
			:aria-label="props.label"
			class="min-w-0 flex-1 basis-48"
			@update:model-value="(value) => (model = String(value))"
		/>
		<Button variant="outline" size="sm" icon="image" @click="choose">{{ __('Choose') }}</Button>
		<IconButton v-if="model" icon="x" :label="sprintf(__('Clear %s'), props.label)" size="sm" @click="model = ''" />
	</div>
</template>
